import { prisma } from "@/lib/db/prisma";
import { recordAudit, type AuditActor } from "@/lib/audit";
import { canonicalJson, randomId, sha256Hex } from "@/lib/hash";
import { can } from "@/lib/rbac";
import { signPayload, verifyPayloadSignature } from "@/lib/signing-service";
import type { DocumentStatus } from "@/types/domain";

export function documentStatusLabel(status: string): string {
  return (
    {
      DRAFT: "Borrador",
      PENDING_SIGNATURE: "Pendiente de firma",
      SIGNED: "Firmado",
      REJECTED: "Rechazado",
    } as Record<string, string>
  )[status] ?? status;
}

export function buildDocumentPayload(input: {
  documentId: string;
  title: string;
  content: string;
  contentHash: string;
}) {
  return {
    documentId: input.documentId,
    title: input.title,
    contentHash: input.contentHash,
    content: input.content,
  };
}

export async function createDocument(input: {
  title: string;
  content: string;
  status: DocumentStatus;
}, actor: AuditActor) {
  if (!can(actor.role, "CREATE_DOCUMENT")) {
    await recordAudit({
      actor,
      action: "PERMISSION_DENIED",
      resourceType: "document",
      status: "DENIED",
      detail: "Denied document creation",
    });
    throw new Error("No tienes permisos para crear documentos.");
  }

  const title = input.title.trim();
  const content = input.content.trim();
  if (!title || !content) throw new Error("Titulo y contenido son obligatorios.");

  const id = randomId("doc");
  const contentHash = sha256Hex(canonicalJson({ documentId: id, title, content }));
  const document = await prisma.document.create({
    data: {
      id,
      title,
      content,
      status: input.status === "DRAFT" ? "DRAFT" : "PENDING_SIGNATURE",
      contentHash,
      createdByUserId: actor.id,
    },
  });

  await recordAudit({
    actor,
    action: "DOCUMENT_CREATE",
    resourceType: "document",
    resourceId: id,
    status: "SUCCESS",
    detail: `Created document ${title}`,
  });

  return document;
}

export async function signDocument(documentId: string, actor: AuditActor) {
  if (!can(actor.role, "SIGN_DOCUMENT")) {
    await recordAudit({
      actor,
      action: "PERMISSION_DENIED",
      resourceType: "document",
      resourceId: documentId,
      status: "DENIED",
      detail: "Denied document signature",
    });
    throw new Error("Solo ADMIN puede firmar documentos.");
  }

  const document = await prisma.document.findUnique({ where: { id: documentId } });
  if (!document) throw new Error("Documento no encontrado.");
  if (document.status !== "PENDING_SIGNATURE") throw new Error("Solo se firman documentos pendientes.");

  const payload = buildDocumentPayload({
    documentId: document.id,
    title: document.title,
    content: document.content,
    contentHash: document.contentHash,
  });
  const signed = await signPayload(payload);

  const updated = await prisma.document.update({
    where: { id: document.id },
    data: {
      status: "SIGNED",
      signature: signed.signature,
      signatureAlgorithm: signed.algorithm,
      signingKeyId: signed.keyFingerprint,
      signedByUserId: actor.id,
      signedAt: new Date(signed.signedAt),
    },
  });

  await recordAudit({
    actor,
    action: "DOCUMENT_SIGN",
    resourceType: "document",
    resourceId: document.id,
    status: "SUCCESS",
    detail: "Document signed with institutional GPG key",
  });

  return updated;
}

export async function rejectDocument(documentId: string, reason: string, actor: AuditActor) {
  if (!can(actor.role, "SIGN_DOCUMENT")) {
    await recordAudit({
      actor,
      action: "PERMISSION_DENIED",
      resourceType: "document",
      resourceId: documentId,
      status: "DENIED",
      detail: "Denied document rejection",
    });
    throw new Error("Solo ADMIN puede rechazar documentos pendientes.");
  }

  const document = await prisma.document.findUnique({ where: { id: documentId } });
  if (!document) throw new Error("Documento no encontrado.");
  if (document.status !== "PENDING_SIGNATURE") throw new Error("Solo se rechazan documentos pendientes.");

  const updated = await prisma.document.update({
    where: { id: documentId },
    data: {
      status: "REJECTED",
      rejectedByUserId: actor.id,
      rejectedAt: new Date(),
      rejectionReason: reason.trim() || "Rechazado por revision administrativa.",
    },
  });

  await recordAudit({
    actor,
    action: "DOCUMENT_REJECT",
    resourceType: "document",
    resourceId: document.id,
    status: "SUCCESS",
    detail: updated.rejectionReason ?? undefined,
  });

  return updated;
}

export async function verifyDocumentSignature(documentId: string) {
  const document = await prisma.document.findUnique({ where: { id: documentId } });
  if (!document?.signature) return null;
  return verifyPayloadSignature(
    buildDocumentPayload({
      documentId: document.id,
      title: document.title,
      content: document.content,
      contentHash: document.contentHash,
    }),
    document.signature,
  );
}
