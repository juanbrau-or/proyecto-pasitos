import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "crypto";
import { prisma } from "@/lib/db/prisma";
import { recordAudit, type AuditActor } from "@/lib/audit";
import { randomId, sha256Hex } from "@/lib/hash";
import { can } from "@/lib/rbac";
import { readPrivateFile, secureFileStorageKey, writePrivateFile } from "@/lib/storage";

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
  const encrypted = encryptBuffer(input.buffer);
  const storageKey = secureFileStorageKey(id);
  await writePrivateFile(storageKey, encrypted.encrypted);

  const secureFile = await prisma.secureFile.create({
    data: {
      id,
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

  const secureFile = await prisma.secureFile.findUnique({ where: { id: fileId } });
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
