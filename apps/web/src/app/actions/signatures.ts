"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db/prisma";
import { getCurrentSession } from "@/lib/auth";
import { generateDocumentHash } from "@/lib/signatures";
import type { ActionResult, InstitutionalDocumentRecord } from "@/types/domain";

function mapSignedDocument(document: {
  id: string;
  title: string;
  documentType: "AGREEMENT" | "LETTER";
  content: string;
  contentHash: string;
  status: "PENDING" | "SIGNED";
  createdAt: Date;
  signedAt: Date | null;
  signedByDirectorId: string | null;
  signatureHash: string | null;
}): InstitutionalDocumentRecord {
  return {
    id: document.id,
    title: document.title,
    documentType: document.documentType,
    content: document.content,
    contentHash: document.contentHash,
    status: document.status,
    createdAt: document.createdAt.toISOString(),
    signedAt: document.signedAt?.toISOString() ?? null,
    signedByDirectorId: document.signedByDirectorId,
    signatureHash: document.signatureHash,
  };
}

function actionError(message: string): ActionResult<InstitutionalDocumentRecord> {
  return { success: false, error: message };
}

export async function signDocumentAction(documentId: string): Promise<ActionResult<InstitutionalDocumentRecord>> {
  const session = await getCurrentSession();

  if (session === null || session.role !== "DIRECTOR") {
    return actionError("No autorizado. Solo la Direccion puede firmar documentos.");
  }

  if (documentId.trim() === "") {
    return actionError("Documento invalido.");
  }

  try {
    const document = await prisma.document.findUnique({ where: { id: documentId } });

    if (document === null) {
      return actionError("Documento no encontrado.");
    }

    if (document.status !== "PENDING") {
      return actionError("Este documento ya fue firmado y no puede volver a firmarse.");
    }

    const signedAt = new Date();
    const signatureHash = await generateDocumentHash(document.id, document.content, session.userId, signedAt);

    const signedDocument = await prisma.$transaction(async (tx) => {
      const updateResult = await tx.document.updateMany({
        where: {
          id: document.id,
          status: "PENDING",
        },
        data: {
          status: "SIGNED",
          signatureHash,
          signedAt,
          signedByDirectorId: session.userId,
        },
      });

      if (updateResult.count !== 1) {
        throw new Error("Este documento ya fue firmado y no puede volver a firmarse.");
      }

      await tx.auditLog.create({
        data: {
          userId: session.userId,
          userRole: session.role,
          action: "SIGN_DOCUMENT",
          resourceId: document.id,
          status: "SUCCESS",
          timestamp: signedAt,
        },
      });

      return tx.document.findUniqueOrThrow({ where: { id: document.id } });
    });

    revalidatePath("/dashboard");
    revalidatePath("/dashboard/signatures");
    return { success: true, data: mapSignedDocument(signedDocument) };
  } catch (error) {
    const message = error instanceof Error ? error.message : "No fue posible firmar el documento.";
    return actionError(message);
  }
}
