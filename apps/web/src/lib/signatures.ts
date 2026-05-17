import "server-only";

import { createHash } from "crypto";

function getSignatureSecret(): string {
  const secret = process.env.ENCRYPTION_KEY;
  if (secret === undefined || secret.trim() === "") {
    throw new Error("ENCRYPTION_KEY no esta configurada para generar firmas criptograficas.");
  }
  return secret;
}

export async function generateDocumentHash(
  documentId: string,
  content: string,
  directorId: string,
  timestamp: Date,
): Promise<string> {
  const deterministicPayload = [
    documentId,
    content,
    directorId,
    timestamp.toISOString(),
    getSignatureSecret(),
  ].join("|");

  return createHash("sha256").update(deterministicPayload, "utf8").digest("hex");
}
