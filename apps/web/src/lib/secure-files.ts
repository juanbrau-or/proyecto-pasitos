import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "crypto";
import { prisma } from "@/lib/db/prisma";
import { recordAudit, type AuditActor } from "@/lib/audit";
import { randomId, sha256Hex } from "@/lib/hash";
import { can } from "@/lib/rbac";
import { deletePrivateFile, readPrivateFile, secureFileStorageKey, writePrivateFile } from "@/lib/storage";

export const DEFAULT_SECURE_FOLDER_ID = "folder_general";
export const DEFAULT_SECURE_FOLDER_NAME = "Inicio";

export interface FolderOption {
  id: string;
  name: string;
  path: string;
  parentId: string | null;
}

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

function normalizeFolderName(name: string): string {
  return name.trim().replace(/\s+/g, " ");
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

  if (existing && !existing.deletedAt) return { id: existing.id, name: DEFAULT_SECURE_FOLDER_NAME };
  if (existing?.deletedAt) {
    const restored = await prisma.secureFolder.update({
      where: { id: DEFAULT_SECURE_FOLDER_ID },
      data: { name: DEFAULT_SECURE_FOLDER_NAME, parentId: null, deletedAt: null, deletedByUserId: null },
      select: { id: true, name: true },
    });
    return { id: restored.id, name: DEFAULT_SECURE_FOLDER_NAME };
  }

  return prisma.secureFolder.create({
    data: {
      id: DEFAULT_SECURE_FOLDER_ID,
      name: DEFAULT_SECURE_FOLDER_NAME,
      description: "Carpeta raiz para expedientes cifrados.",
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

async function assertNoDuplicateSibling(name: string, parentId: string | null, excludeId?: string): Promise<void> {
  const existing = await prisma.secureFolder.findFirst({
    where: {
      name,
      parentId,
      deletedAt: null,
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    select: { id: true },
  });
  if (existing) throw new Error("Ya existe una carpeta activa con ese nombre en esta ubicacion.");
}

export async function listFolderOptions(): Promise<FolderOption[]> {
  await ensureDefaultSecureFolder();
  const folders = await prisma.secureFolder.findMany({
    where: { deletedAt: null },
    orderBy: [{ name: "asc" }],
    select: { id: true, name: true, parentId: true },
  });
  const byParent = new Map<string | null, typeof folders>();
  for (const folder of folders) {
    const siblings = byParent.get(folder.parentId) ?? [];
    siblings.push(folder);
    byParent.set(folder.parentId, siblings);
  }

  const options: FolderOption[] = [];
  const walk = (parentId: string | null, parentPath: string) => {
    const siblings = byParent.get(parentId) ?? [];
    for (const folder of siblings) {
      const visibleName = folder.id === DEFAULT_SECURE_FOLDER_ID ? DEFAULT_SECURE_FOLDER_NAME : folder.name;
      const path = parentPath ? `${parentPath} / ${visibleName}` : visibleName;
      options.push({ id: folder.id, name: visibleName, path, parentId: folder.parentId });
      walk(folder.id, path);
    }
  };

  walk(null, "");
  return options;
}

export async function folderBreadcrumb(folderId: string): Promise<FolderOption[]> {
  const options = await listFolderOptions();
  const byId = new Map(options.map((folder) => [folder.id, folder]));
  const path: FolderOption[] = [];
  let current = byId.get(folderId);
  while (current) {
    path.unshift(current);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return path;
}

async function isDescendantFolder(folderId: string, possibleParentId: string): Promise<boolean> {
  let current = await prisma.secureFolder.findFirst({
    where: { id: possibleParentId, deletedAt: null },
    select: { id: true, parentId: true },
  });
  while (current) {
    if (current.parentId === folderId) return true;
    current = current.parentId
      ? await prisma.secureFolder.findFirst({
          where: { id: current.parentId, deletedAt: null },
          select: { id: true, parentId: true },
        })
      : null;
  }
  return false;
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
    detail: `Uploaded encrypted file ${input.originalName} into folder ${folderId}`,
  });

  return secureFile;
}

export async function createSecureFolder(input: { name: string; description?: string | null; parentId?: string | null }, actor: AuditActor) {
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

  const name = normalizeFolderName(input.name);
  if (!name) throw new Error("El nombre de la carpeta es obligatorio.");
  const parentId = await resolveActiveFolderId(input.parentId, actor.id);
  await assertNoDuplicateSibling(name, parentId);

  const folder = await prisma.secureFolder.create({
    data: {
      id: randomId("folder"),
      name,
      description: input.description?.trim() || null,
      parentId,
      createdByUserId: actor.id,
    },
  });

  await recordAudit({
    actor,
    action: "CREATE_FOLDER",
    resourceType: "secure_folder",
    resourceId: folder.id,
    status: "SUCCESS",
    detail: `Created secure folder ${name} under ${parentId}`,
  });

  return folder;
}

export async function renameSecureFolder(folderId: string, name: string, actor: AuditActor) {
  if (!can(actor.role, "RENAME_FOLDER")) {
    await recordAudit({
      actor,
      action: "PERMISSION_DENIED",
      resourceType: "secure_folder",
      resourceId: folderId,
      status: "DENIED",
      detail: "Denied secure folder rename",
    });
    throw new Error("No tienes permisos para renombrar carpetas.");
  }
  if (folderId === DEFAULT_SECURE_FOLDER_ID) throw new Error("La carpeta raiz no se puede renombrar.");

  const folder = await prisma.secureFolder.findFirst({ where: { id: folderId, deletedAt: null } });
  if (!folder) throw new Error("Carpeta no encontrada.");
  const cleanName = normalizeFolderName(name);
  if (!cleanName) throw new Error("El nombre de la carpeta es obligatorio.");
  await assertNoDuplicateSibling(cleanName, folder.parentId, folder.id);

  const renamed = await prisma.secureFolder.update({
    where: { id: folder.id },
    data: { name: cleanName },
  });

  await recordAudit({
    actor,
    action: "RENAME_FOLDER",
    resourceType: "secure_folder",
    resourceId: folder.id,
    status: "SUCCESS",
    detail: `Renamed folder to ${cleanName}`,
  });

  return renamed;
}

export async function moveSecureFolder(folderId: string, parentId: string, actor: AuditActor) {
  if (!can(actor.role, "MOVE_FOLDER")) {
    await recordAudit({
      actor,
      action: "PERMISSION_DENIED",
      resourceType: "secure_folder",
      resourceId: folderId,
      status: "DENIED",
      detail: "Denied secure folder move",
    });
    throw new Error("No tienes permisos para mover carpetas.");
  }
  if (folderId === DEFAULT_SECURE_FOLDER_ID) throw new Error("La carpeta raiz no se puede mover.");

  const folder = await prisma.secureFolder.findFirst({ where: { id: folderId, deletedAt: null } });
  if (!folder) throw new Error("Carpeta no encontrada.");
  const targetParentId = await resolveActiveFolderId(parentId, actor.id);
  if (targetParentId === folder.id) throw new Error("Una carpeta no puede moverse dentro de si misma.");
  if (await isDescendantFolder(folder.id, targetParentId)) {
    throw new Error("No se puede mover una carpeta dentro de una subcarpeta propia.");
  }
  await assertNoDuplicateSibling(folder.name, targetParentId, folder.id);

  const moved = await prisma.secureFolder.update({
    where: { id: folder.id },
    data: { parentId: targetParentId },
  });

  await recordAudit({
    actor,
    action: "MOVE_FOLDER",
    resourceType: "secure_folder",
    resourceId: folder.id,
    status: "SUCCESS",
    detail: `Moved folder to parent ${targetParentId}`,
  });

  return moved;
}

export async function deleteSecureFolder(folderId: string, actor: AuditActor) {
  if (!can(actor.role, "DELETE_FOLDER")) {
    await recordAudit({
      actor,
      action: "PERMISSION_DENIED",
      resourceType: "secure_folder",
      resourceId: folderId,
      status: "DENIED",
      detail: "Denied secure folder deletion",
    });
    throw new Error("No tienes permisos para eliminar carpetas.");
  }
  if (folderId === DEFAULT_SECURE_FOLDER_ID) throw new Error("La carpeta raiz no se puede eliminar.");

  const folder = await prisma.secureFolder.findFirst({ where: { id: folderId, deletedAt: null } });
  if (!folder) throw new Error("Carpeta no encontrada.");
  const [files, children] = await Promise.all([
    prisma.secureFile.count({ where: { folderId: folder.id, deletedAt: null } }),
    prisma.secureFolder.count({ where: { parentId: folder.id, deletedAt: null } }),
  ]);
  if (files > 0 || children > 0) {
    await recordAudit({
      actor,
      action: "DELETE_FOLDER",
      resourceType: "secure_folder",
      resourceId: folder.id,
      status: "DENIED",
      detail: `Folder not empty. files=${files} children=${children}`,
    });
    throw new Error("Solo se pueden eliminar carpetas vacias.");
  }

  const deleted = await prisma.secureFolder.update({
    where: { id: folder.id },
    data: { deletedAt: new Date(), deletedByUserId: actor.id },
  });

  await recordAudit({
    actor,
    action: "DELETE_FOLDER",
    resourceType: "secure_folder",
    resourceId: folder.id,
    status: "SUCCESS",
    detail: "Deleted empty secure folder",
  });

  return deleted;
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
