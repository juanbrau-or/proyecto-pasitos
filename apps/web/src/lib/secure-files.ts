import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "crypto";
import { prisma } from "@/lib/db/prisma";
import { recordAudit, type AuditActor } from "@/lib/audit";
import { randomId, sha256Hex } from "@/lib/hash";
import { can } from "@/lib/rbac";
import { deletePrivateFile, readPrivateFile, secureFileStorageKey, writePrivateFile } from "@/lib/storage";

export const DEFAULT_SECURE_FOLDER_ID = "folder_general";
export const DEFAULT_SECURE_FOLDER_NAME = "General";

function encryptionKey(): Buffer {
  const secret = process.env.ENCRYPTION_KEY ?? "dev-only-pasitos-file-key-change-me";
  return scryptSync(secret, "pasitos-secure-files-v1", 32);
}

export function encryptBuffer(buffer: Buffer): {
  encrypted: Buffer;
  ivBase64: string;
  authTagBase64: string;
} {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(buffer), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    encrypted,
    ivBase64: iv.toString("base64"),
    authTagBase64: authTag.toString("base64"),
  };
}

export function decryptBuffer(encrypted: Buffer, ivBase64: string, authTagBase64: string): Buffer {
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(ivBase64, "base64"));
  decipher.setAuthTag(Buffer.from(authTagBase64, "base64"));
  return Buffer.concat([decipher.update(encrypted), decipher.final()]);
}

export async function uploadSecureFile(input: {
  folderId?: string | null;
  subjectName: string;
  description?: string | null;
  originalName: string;
  mimeType: string;
  buffer: Buffer;
}, actor: AuditActor) {
  if (!can(actor.role, "UPLOAD_FILE")) {
    await recordAudit({
      actor,
      action: "PERMISSION_DENIED",
      resourceType: "secure_file",
      status: "DENIED",
      detail: "Denied secure file upload",
    });
    throw new Error("No tienes permisos para subir expedientes.");
  }

  if (!input.subjectName.trim() || input.buffer.length === 0) {
    throw new Error("El expediente requiere persona/asunto y archivo.");
  }

  const id = randomId("file");
  const folderId = await resolveActiveFolderId(input.folderId, actor.id);
  const encrypted = encryptBuffer(input.buffer);
  const storageKey = secureFileStorageKey(id);
  await writePrivateFile(storageKey, encrypted.encrypted);

  const secureFile = await prisma.secureFile.create({
    data: {
      id,
      folderId,
      subjectName: input.subjectName.trim(),
      description: input.description?.trim() || null,
      originalName: input.originalName,
      mimeType: input.mimeType || "application/octet-stream",
      byteSize: input.buffer.length,
      storageKey,
      ivBase64: encrypted.ivBase64,
      authTagBase64: encrypted.authTagBase64,
      contentHash: sha256Hex(input.buffer),
      createdByUserId: actor.id,
    },
  });

  await recordAudit({
    actor,
    action: "SECURE_FILE_UPLOAD",
    resourceType: "secure_file",
    resourceId: id,
    status: "SUCCESS",
    detail: `Uploaded encrypted file ${input.originalName}`,
  });

  return secureFile;
}

async function defaultFolderCreatorId(fallbackUserId?: string): Promise<string> {
  if (fallbackUserId) return fallbackUserId;
  const admin = await prisma.user.findFirst({
    where: { role: "ADMIN", active: true },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  return admin?.id ?? "system";
}

export async function ensureDefaultSecureFolder(createdByUserId?: string): Promise<{ id: string; name: string }> {
  const existing = await prisma.secureFolder.findUnique({
    where: { id: DEFAULT_SECURE_FOLDER_ID },
    select: { id: true, name: true, deletedAt: true },
  });

  if (existing && !existing.deletedAt) return { id: existing.id, name: existing.name };
  if (existing?.deletedAt) {
    const restored = await prisma.secureFolder.update({
      where: { id: DEFAULT_SECURE_FOLDER_ID },
      data: { name: DEFAULT_SECURE_FOLDER_NAME, deletedAt: null, deletedByUserId: null },
      select: { id: true, name: true },
    });
    return restored;
  }

  return prisma.secureFolder.create({
    data: {
      id: DEFAULT_SECURE_FOLDER_ID,
      name: DEFAULT_SECURE_FOLDER_NAME,
      description: "Carpeta default para expedientes cifrados.",
      createdByUserId: await defaultFolderCreatorId(createdByUserId),
    },
    select: { id: true, name: true },
  });
}

export async function backfillDefaultFolder(): Promise<void> {
  const folder = await ensureDefaultSecureFolder();
  await prisma.secureFile.updateMany({
    where: { folderId: null },
    data: { folderId: folder.id },
  });
}

async function resolveActiveFolderId(folderId: string | null | undefined, actorId: string): Promise<string> {
  const requested = folderId?.trim();
  if (!requested) return (await ensureDefaultSecureFolder(actorId)).id;

  const folder = await prisma.secureFolder.findFirst({
    where: { id: requested, deletedAt: null },
    select: { id: true },
  });
  if (!folder) throw new Error("La carpeta seleccionada no existe o no esta disponible.");
  return folder.id;
}

export async function createSecureFolder(input: { name: string; description?: string | null }, actor: AuditActor) {
  if (!can(actor.role, "CREATE_FOLDER")) {
    await recordAudit({
      actor,
      action: "PERMISSION_DENIED",
      resourceType: "secure_folder",
      status: "DENIED",
      detail: "Denied secure folder creation",
    });
    throw new Error("No tienes permisos para crear carpetas.");
  }

  const name = input.name.trim();
  if (!name) throw new Error("El nombre de la carpeta es obligatorio.");

  const existing = await prisma.secureFolder.findFirst({
    where: { name, deletedAt: null },
    select: { id: true },
  });
  if (existing) throw new Error("Ya existe una carpeta activa con ese nombre.");

  const folder = await prisma.secureFolder.create({
    data: {
      id: randomId("folder"),
      name,
      description: input.description?.trim() || null,
      createdByUserId: actor.id,
    },
  });

  await recordAudit({
    actor,
    action: "CREATE_FOLDER",
    resourceType: "secure_folder",
    resourceId: folder.id,
    status: "SUCCESS",
    detail: `Created secure folder ${name}`,
  });

  return folder;
}

export async function moveSecureFile(fileId: string, folderId: string, actor: AuditActor) {
  if (!can(actor.role, "MOVE_SECURE_FILE")) {
    await recordAudit({
      actor,
      action: "PERMISSION_DENIED",
      resourceType: "secure_file",
      resourceId: fileId,
      status: "DENIED",
      detail: "Denied secure file move",
    });
    throw new Error("No tienes permisos para mover expedientes.");
  }

  const targetFolderId = await resolveActiveFolderId(folderId, actor.id);
  const secureFile = await prisma.secureFile.findFirst({ where: { id: fileId, deletedAt: null } });
  if (!secureFile) throw new Error("Expediente no encontrado.");

  const moved = await prisma.secureFile.update({
    where: { id: fileId },
    data: { folderId: targetFolderId },
  });

  await recordAudit({
    actor,
    action: "MOVE_SECURE_FILE",
    resourceType: "secure_file",
    resourceId: fileId,
    status: "SUCCESS",
    detail: `Moved secure file to folder ${targetFolderId}`,
  });

  return moved;
}

export async function deleteSecureFile(fileId: string, reason: string, actor: AuditActor) {
  if (!can(actor.role, "DELETE_SECURE_FILE")) {
    await recordAudit({
      actor,
      action: "PERMISSION_DENIED",
      resourceType: "secure_file",
      resourceId: fileId,
      status: "DENIED",
      detail: "Denied secure file deletion",
    });
    throw new Error("No tienes permisos para eliminar expedientes.");
  }

  const cleanReason = reason.trim();
  if (!cleanReason) throw new Error("El motivo de eliminacion es obligatorio.");

  const secureFile = await prisma.secureFile.findFirst({ where: { id: fileId, deletedAt: null } });
  if (!secureFile) throw new Error("Expediente no encontrado.");

  if (actor.role !== "ADMIN" && secureFile.createdByUserId !== actor.id) {
    await recordAudit({
      actor,
      action: "DELETE_SECURE_FILE",
      resourceType: "secure_file",
      resourceId: fileId,
      status: "DENIED",
      detail: "STAFF can only delete files they uploaded",
    });
    throw new Error("Solo puedes eliminar expedientes que subiste.");
  }

  const deleted = await prisma.secureFile.update({
    where: { id: fileId },
    data: {
      deletedAt: new Date(),
      deletedByUserId: actor.id,
      deleteReason: cleanReason,
    },
  });

  await deletePrivateFile(secureFile.storageKey);

  await recordAudit({
    actor,
    action: "DELETE_SECURE_FILE",
    resourceType: "secure_file",
    resourceId: fileId,
    status: "SUCCESS",
    detail: cleanReason,
  });

  return deleted;
}

export async function readSecureFilePlaintext(
  fileId: string,
  actor: AuditActor,
  mode: "preview" | "download",
): Promise<{ buffer: Buffer; mimeType: string; originalName: string } | null> {
  const permission = mode === "preview" ? "PREVIEW_FILE" : "DOWNLOAD_FILE";
  if (!can(actor.role, permission)) {
    await recordAudit({
      actor,
      action: "PERMISSION_DENIED",
      resourceType: "secure_file",
      resourceId: fileId,
      status: "DENIED",
      detail: `Denied secure file ${mode}`,
    });
    throw new Error("No tienes permisos para abrir contenido desencriptado.");
  }

  const secureFile = await prisma.secureFile.findFirst({ where: { id: fileId, deletedAt: null } });
  if (!secureFile) return null;

  const encrypted = await readPrivateFile(secureFile.storageKey);
  const buffer = decryptBuffer(encrypted, secureFile.ivBase64, secureFile.authTagBase64);

  await recordAudit({
    actor,
    action: mode === "preview" ? "SECURE_FILE_PREVIEW" : "SECURE_FILE_DOWNLOAD",
    resourceType: "secure_file",
    resourceId: fileId,
    status: "SUCCESS",
    detail: `${mode} ${secureFile.originalName}`,
  });

  return {
    buffer,
    mimeType: secureFile.mimeType,
    originalName: secureFile.originalName,
  };
}

export function canPreviewMime(mimeType: string): boolean {
  return mimeType.startsWith("text/") || mimeType.startsWith("image/") || mimeType === "application/pdf";
}
