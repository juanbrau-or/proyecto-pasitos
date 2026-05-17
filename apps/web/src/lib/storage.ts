import "server-only";

import { createCipheriv, randomBytes, scryptSync } from "crypto";
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { recordAuditLog } from "@/lib/audit";
import { secureFilesRepository } from "@/lib/db/repositories";
import type { AuthSession } from "@/types/auth";
import type { SecureFileRecord, SignedFileAccess } from "@/types/domain";

const algorithm = "aes-256-gcm";
const signedUrlTtlSeconds = 15 * 60;

interface StorageConfig {
  bucket: string;
  region: string;
  endpoint?: string;
  forcePathStyle: boolean;
}

function getEncryptionKey(): Buffer {
  const secret = process.env.ENCRYPTION_KEY ?? process.env.PASITOS_STORAGE_SECRET;
  if (secret === undefined || secret.trim().length < 24) {
    return scryptSync("pasitos-dev-encryption-key-change-before-production", "pasitos-secure-files", 32);
  }
  return scryptSync(secret, "pasitos-secure-files", 32);
}

function getStorageConfig(): StorageConfig | null {
  const bucket = process.env.S3_BUCKET_NAME;
  const region = process.env.S3_REGION ?? "us-east-1";

  if (bucket === undefined || bucket.trim() === "") {
    return null;
  }

  return {
    bucket,
    region,
    endpoint: process.env.S3_ENDPOINT,
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
  };
}

function getS3Client(config: StorageConfig): S3Client {
  return new S3Client({
    region: config.region,
    endpoint: config.endpoint,
    forcePathStyle: config.forcePathStyle,
  });
}

function canAccessFiles(session: AuthSession): boolean {
  return session.role === "ADMIN" || session.role === "STAFF" || session.role === "DIRECTOR";
}

function encryptPayload(content: string): {
  encrypted: Buffer;
  ivBase64: string;
  authTagBase64: string;
} {
  const iv = randomBytes(12);
  const cipher = createCipheriv(algorithm, getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(content, "utf8"), cipher.final()]);

  return {
    encrypted,
    ivBase64: iv.toString("base64"),
    authTagBase64: cipher.getAuthTag().toString("base64"),
  };
}

async function uploadEncryptedObject(input: {
  storageKey: string;
  encrypted: Buffer;
  mimeType: string;
}): Promise<boolean> {
  const config = getStorageConfig();
  if (config === null) {
    return false;
  }

  try {
    await getS3Client(config).send(
      new PutObjectCommand({
        Bucket: config.bucket,
        Key: input.storageKey,
        Body: input.encrypted,
        ContentType: "application/octet-stream",
        Metadata: {
          originalMimeType: input.mimeType,
          encrypted: "aes-256-gcm",
        },
      }),
    );
    return true;
  } catch (error) {
    console.error("[pasitos-storage] S3 upload failed; metadata persisted in degraded mode.", error);
    return false;
  }
}

export async function uploadPrivateObject(input: {
  storageKey: string;
  body: Buffer;
  contentType: string;
  metadata?: Record<string, string>;
}): Promise<void> {
  const config = getStorageConfig();
  if (config === null) {
    throw new Error("El almacenamiento S3/MinIO no esta configurado.");
  }

  await getS3Client(config).send(
    new PutObjectCommand({
      Bucket: config.bucket,
      Key: input.storageKey,
      Body: input.body,
      ContentType: input.contentType,
      Metadata: input.metadata,
    }),
  );
}

export async function createPresignedReadUrl(
  storageKey: string,
  responseContentType = "application/octet-stream",
): Promise<{ url: string; expiresAt: string } | null> {
  const config = getStorageConfig();
  if (config === null) {
    return null;
  }

  try {
    const command = new GetObjectCommand({
      Bucket: config.bucket,
      Key: storageKey,
      ResponseContentType: responseContentType,
    });
    const url = await getSignedUrl(getS3Client(config), command, { expiresIn: signedUrlTtlSeconds });
    return {
      url,
      expiresAt: new Date(Date.now() + signedUrlTtlSeconds * 1000).toISOString(),
    };
  } catch (error) {
    console.error("[pasitos-storage] Failed to create presigned URL.", error);
    return null;
  }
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

  const encrypted = encryptPayload(input.content);
  const timestamp = new Date().toISOString();
  const storageKey = `beneficiary-files/${resourceId}/${input.fileName}.enc`;
  await uploadEncryptedObject({ storageKey, encrypted: encrypted.encrypted, mimeType: input.mimeType });

  const record = await secureFilesRepository.create({
    id: resourceId,
    beneficiaryName: input.beneficiaryName,
    fileName: input.fileName,
    mimeType: input.mimeType,
    storageKey,
    encryptedMetadataBase64: Buffer.from(
      JSON.stringify({
        originalFileName: input.fileName,
        beneficiaryName: input.beneficiaryName,
        encryption: algorithm,
      }),
      "utf8",
    ).toString("base64"),
    ivBase64: encrypted.ivBase64,
    authTagBase64: encrypted.authTagBase64,
    createdAt: timestamp,
    createdByUserId: session.userId,
    updatedAt: timestamp,
  });
  await recordAuditLog({ session, action: "WRITE", resourceId, status: "SUCCESS" });
  return record;
}

export async function getSecureFileAccess(resourceId: string, session: AuthSession): Promise<SignedFileAccess | null> {
  if (!canAccessFiles(session)) {
    await recordAuditLog({ session, action: "READ", resourceId, status: "DENIED" });
    throw new Error("Acceso denegado al gestor de expedientes.");
  }

  const record = await secureFilesRepository.findById(resourceId);
  if (record === null) {
    await recordAuditLog({ session, action: "READ", resourceId, status: "DENIED" });
    return null;
  }

  const signedAccess = await createPresignedReadUrl(record.storageKey);
  await recordAuditLog({ session, action: "READ", resourceId, status: signedAccess === null ? "DENIED" : "SUCCESS" });

  return {
    record,
    signedUrl: signedAccess?.url ?? null,
    expiresAt: signedAccess?.expiresAt ?? null,
  };
}
