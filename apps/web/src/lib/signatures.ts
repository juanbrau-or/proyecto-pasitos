import "server-only";

import { documentsRepository } from "@/lib/db/repositories";
import { sha256Hex, sha256HexSync } from "@/lib/crypto";
import type { AuthSession } from "@/types/auth";
import type { InstitutionalDocumentRecord } from "@/types/domain";

export async function signDocument(
  documentId: string,
  session: AuthSession,
): Promise<InstitutionalDocumentRecord | null> {
  const document = await documentsRepository.findById(documentId);
  if (document === null || document.status === "SIGNED") {
    return document;
  }

  const signedAt = new Date().toISOString();
  const signatureHash = await sha256Hex(
    JSON.stringify({
      content: document.content,
      contentHash: document.contentHash,
      directorId: session.userId,
      timestamp: signedAt,
    }),
  );

  return documentsRepository.update(documentId, {
    status: "SIGNED",
    signedAt,
    signedByDirectorId: session.userId,
    contentHash: document.contentHash || sha256HexSync(document.content),
    signatureHash,
  });
}
