import "server-only";

import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "crypto";
import { recordAuditLog } from "@/lib/audit";
import { secureFilesRepository } from "@/lib/db/repositories";
import type { AuthSession } from "@/types/auth";
import type { SecureFileRecord } from "@/types/domain";

const algorithm = "aes-256-gcm";

function getStorageKey(): Buffer {
  const secret = process.env.PASITOS_STORAGE_SECRET ?? "pasitos-dev-storage-secret-change-before-production";
  return scryptSync(secret, "pasitos-secure-files", 32);
}

function canAccessFiles(session: AuthSession): boolean {
  return session.role === "ADMIN" || session.role === "STAFF" || session.role === "DIRECTOR";
}

export async function createSecureFile(
  input: {
    beneficiaryName: string;
    fileName: string;
    mimeType: string;
    content: string;
  },
  session: AuthSession,
): Promise<SecureFileRecord> {
  const resourceId = crypto.randomUUID();
  if (!canAccessFiles(session)) {
    await recordAuditLog({ session, action: "WRITE", resourceId, status: "DENIED" });
    throw new Error("Acceso denegado al gestor de expedientes.");
  }

  const iv = randomBytes(12);
  const cipher = createCipheriv(algorithm, getStorageKey(), iv);
  const encrypted = Buffer.concat([cipher.update(input.content, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  const timestamp = new Date().toISOString();

  const record = await secureFilesRepository.create({
    id: resourceId,
    beneficiaryName: input.beneficiaryName,
    fileName: input.fileName,
    mimeType: input.mimeType,
    encryptedPayloadBase64: encrypted.toString("base64"),
    ivBase64: iv.toString("base64"),
    authTagBase64: authTag.toString("base64"),
    createdAt: timestamp,
    createdByUserId: session.userId,
    updatedAt: timestamp,
  });
  await recordAuditLog({ session, action: "WRITE", resourceId, status: "SUCCESS" });
  return record;
}

export async function readSecureFile(
  resourceId: string,
  session: AuthSession,
): Promise<{ record: SecureFileRecord; content: string } | null> {
  if (!canAccessFiles(session)) {
    await recordAuditLog({ session, action: "READ", resourceId, status: "DENIED" });
    throw new Error("Acceso denegado al gestor de expedientes.");
  }

  const record = await secureFilesRepository.findById(resourceId);
  if (record === null) {
    await recordAuditLog({ session, action: "READ", resourceId, status: "DENIED" });
    return null;
  }

  const decipher = createDecipheriv(
    algorithm,
    getStorageKey(),
    Buffer.from(record.ivBase64, "base64"),
  );
  decipher.setAuthTag(Buffer.from(record.authTagBase64, "base64"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(record.encryptedPayloadBase64, "base64")),
    decipher.final(),
  ]).toString("utf8");

  await recordAuditLog({ session, action: "READ", resourceId, status: "SUCCESS" });
  return { record, content: decrypted };
}
