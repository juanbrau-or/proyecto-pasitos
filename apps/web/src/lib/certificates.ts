import { prisma } from "@/lib/db/prisma";
import { recordAudit, type AuditActor } from "@/lib/audit";
import { generateCertificatePdf, certificateVerificationUrl } from "@/lib/certificate-pdf";
import { canonicalJson, randomId, sha256Hex } from "@/lib/hash";
import { can } from "@/lib/rbac";
import { signPayload, verifyPayloadSignature } from "@/lib/signing-service";
import { certificatePdfStorageKey, privateFileExists, writePrivateFile } from "@/lib/storage";
import type { CertificateStatus } from "@/types/domain";

interface CertificateInput {
  studentName: string;
  course: string;
  issueDate: Date;
  expiresAt?: Date | null;
  observations?: string | null;
}

function normalizeText(value: FormDataEntryValue | string | null | undefined): string {
  return String(value ?? "").trim();
}

export function parseDateInput(value: FormDataEntryValue | string | null | undefined): Date {
  const text = normalizeText(value);
  if (!text) return new Date();
  return new Date(`${text}T00:00:00.000Z`);
}

export function parseOptionalDateInput(value: FormDataEntryValue | string | null | undefined): Date | null {
  const text = normalizeText(value);
  if (!text) return null;
  return new Date(`${text}T00:00:00.000Z`);
}

export function certificateStatus(certificate: {
  status?: string | null;
  expiresAt: Date | null;
  revokedAt?: Date | null;
  deletedAt?: Date | null;
}): CertificateStatus {
  if (certificate.deletedAt || certificate.status === "DELETED") return "DELETED";
  if (certificate.revokedAt || certificate.status === "REVOKED") return "REVOKED";
  if (certificate.status === "PENDING_SIGNATURE") return "PENDING_SIGNATURE";
  if (certificate.expiresAt && certificate.expiresAt.getTime() < Date.now()) return "EXPIRED";
  return "VALID";
}

export function certificateStatusLabel(status: CertificateStatus): string {
  return {
    PENDING_SIGNATURE: "Pendiente de firma",
    VALID: "Firmado vigente",
    EXPIRED: "Firmado vencido",
    REVOKED: "Revocado",
    DELETED: "Eliminado",
    NOT_FOUND: "No encontrado",
  }[status];
}

export function buildCertificateContent(input: {
  certificateId: string;
  studentName: string;
  course: string;
  issueDate: Date;
  expiresAt?: Date | null;
}) {
  return {
    certificateId: input.certificateId,
    studentName: input.studentName,
    course: input.course,
    issueDate: input.issueDate.toISOString(),
    expiresAt: input.expiresAt ? input.expiresAt.toISOString() : null,
  };
}

export function buildCertificatePayload(input: {
  certificateId: string;
  studentName: string;
  course: string;
  issueDate: Date;
  expiresAt?: Date | null;
  contentHash: string;
}) {
  return {
    ...buildCertificateContent(input),
    contentHash: input.contentHash,
  };
}

export async function issueCertificate(input: CertificateInput, actor: AuditActor) {
  if (!can(actor.role, "ISSUE_CERTIFICATE")) {
    await recordAudit({
      actor,
      action: "PERMISSION_DENIED",
      resourceType: "certificate",
      status: "DENIED",
      detail: "Denied certificate issuance",
    });
    throw new Error("No tienes permisos para emitir certificados.");
  }

  const studentName = input.studentName.trim();
  const course = input.course.trim();
  if (!studentName || !course) {
    throw new Error("Nombre y curso son obligatorios.");
  }

  const id = randomId("cert");
  const content = buildCertificateContent({
    certificateId: id,
    studentName,
    course,
    issueDate: input.issueDate,
    expiresAt: input.expiresAt ?? null,
  });
  const contentHash = sha256Hex(canonicalJson(content));
  const payload = buildCertificatePayload({
    ...content,
    issueDate: input.issueDate,
    expiresAt: input.expiresAt ?? null,
    contentHash,
  });
  const pdfStorageKey = certificatePdfStorageKey(id);
  const signed = actor.role === "ADMIN" ? await signPayload(payload) : null;

  const certificate = await prisma.certificate.create({
    data: {
      id,
      studentName,
      course,
      issueDate: input.issueDate,
      expiresAt: input.expiresAt ?? null,
      contentHash,
      signature: signed?.signature ?? null,
      signatureAlgorithm: signed?.algorithm ?? null,
      signingKeyId: signed?.keyFingerprint ?? null,
      signedByUserId: signed ? actor.id : null,
      signedAt: signed ? new Date(signed.signedAt) : null,
      issuedByUserId: actor.id,
      createdByUserId: actor.id,
      status: signed ? "SIGNED" : "PENDING_SIGNATURE",
      pdfStorageKey,
      qrCodeUrl: certificateVerificationUrl(id),
    },
  });

  if (signed) {
    const pdf = await generateCertificatePdf(certificate);
    await writePrivateFile(pdfStorageKey, pdf);
  }

  await recordAudit({
    actor,
    action: "CERTIFICATE_ISSUE",
    resourceType: "certificate",
    resourceId: id,
    status: "SUCCESS",
    detail: signed ? `Issued and signed for ${studentName}` : `Created pending signature for ${studentName}`,
  });

  return certificate;
}

export async function issueBatchCertificates(input: {
  course: string;
  issueDate: Date;
  expiresAt?: Date | null;
  names: string[];
}, actor: AuditActor) {
  if (!can(actor.role, "ISSUE_CERTIFICATE_BATCH")) {
    await recordAudit({
      actor,
      action: "PERMISSION_DENIED",
      resourceType: "certificate",
      status: "DENIED",
      detail: "Denied batch issuance",
    });
    throw new Error("No tienes permisos para emitir certificados en lote.");
  }

  const names = input.names.map((name) => name.trim()).filter(Boolean);
  if (!input.course.trim() || names.length === 0) {
    throw new Error("Curso y al menos un nombre son obligatorios.");
  }

  const certificates = [];
  for (const name of names) {
    certificates.push(
      await issueCertificate(
        {
          studentName: name,
          course: input.course,
          issueDate: input.issueDate,
          expiresAt: input.expiresAt ?? null,
        },
        actor,
      ),
    );
  }

  await recordAudit({
    actor,
    action: "CERTIFICATE_BATCH_ISSUE",
    resourceType: "certificate",
    status: "SUCCESS",
    detail: `Batch issued ${certificates.length} certificates`,
  });

  return certificates;
}

export async function ensureCertificatePdf(certificateId: string): Promise<Buffer | null> {
  const certificate = await prisma.certificate.findUnique({ where: { id: certificateId } });
  if (!certificate) return null;
  if (
    certificate.deletedAt ||
    certificate.status === "PENDING_SIGNATURE" ||
    certificate.status === "REVOKED" ||
    certificate.revokedAt ||
    !certificate.signature ||
    !certificate.signatureAlgorithm ||
    !certificate.signedAt
  ) {
    return null;
  }

  if (!(await privateFileExists(certificate.pdfStorageKey))) {
    const pdf = await generateCertificatePdf(certificate);
    await writePrivateFile(certificate.pdfStorageKey, pdf);
    return pdf;
  }

  const { readPrivateFile } = await import("@/lib/storage");
  return readPrivateFile(certificate.pdfStorageKey);
}

export async function verifyCertificateCryptography(certificateId: string) {
  const certificate = await prisma.certificate.findUnique({ where: { id: certificateId } });
  if (!certificate || certificate.deletedAt) return { found: false as const, valid: false, status: "not-found" };
  if (certificate.status === "PENDING_SIGNATURE" || !certificate.signature) {
    return { found: true as const, valid: false, status: "pending-signature" };
  }

  const payload = buildCertificatePayload({
    certificateId: certificate.id,
    studentName: certificate.studentName,
    course: certificate.course,
    issueDate: certificate.issueDate,
    expiresAt: certificate.expiresAt,
    contentHash: certificate.contentHash,
  });

  const verification = await verifyPayloadSignature(payload, certificate.signature);
  return { found: true as const, valid: verification.valid, status: verification.status, fingerprint: verification.fingerprint };
}

async function signOnePendingCertificate(certificateId: string, actor: AuditActor): Promise<boolean> {
  const certificate = await prisma.certificate.findUnique({ where: { id: certificateId } });
  if (!certificate || certificate.deletedAt) {
    await recordAudit({
      actor,
      action: "CERTIFICATE_SIGN",
      resourceType: "certificate",
      resourceId: certificateId,
      status: "ERROR",
      detail: "Certificate not found for signing",
    });
    return false;
  }

  if (certificate.status !== "PENDING_SIGNATURE") {
    await recordAudit({
      actor,
      action: "CERTIFICATE_SIGN",
      resourceType: "certificate",
      resourceId: certificateId,
      status: "ERROR",
      detail: `Certificate is not pending signature: ${certificate.status}`,
    });
    return false;
  }

  const payload = buildCertificatePayload({
    certificateId: certificate.id,
    studentName: certificate.studentName,
    course: certificate.course,
    issueDate: certificate.issueDate,
    expiresAt: certificate.expiresAt,
    contentHash: certificate.contentHash,
  });
  const signed = await signPayload(payload);
  const signedAt = new Date(signed.signedAt);

  const updated = await prisma.certificate.update({
    where: { id: certificate.id },
    data: {
      signature: signed.signature,
      signatureAlgorithm: signed.algorithm,
      signingKeyId: signed.keyFingerprint,
      signedByUserId: actor.id,
      signedAt,
      status: "SIGNED",
    },
  });

  const pdf = await generateCertificatePdf(updated);
  await writePrivateFile(updated.pdfStorageKey, pdf);

  await recordAudit({
    actor,
    action: "CERTIFICATE_SIGN",
    resourceType: "certificate",
    resourceId: certificate.id,
    status: "SUCCESS",
    detail: `Signed certificate for ${certificate.studentName}`,
  });

  return true;
}

export async function signPendingCertificates(certificateIds: string[], actor: AuditActor): Promise<{ signed: number; failed: number }> {
  if (!can(actor.role, "SIGN_CERTIFICATE")) {
    await recordAudit({
      actor,
      action: "PERMISSION_DENIED",
      resourceType: "certificate",
      status: "DENIED",
      detail: "Denied certificate signing",
    });
    throw new Error("No tienes permisos para firmar certificados.");
  }

  const uniqueIds = [...new Set(certificateIds.map((id) => id.trim()).filter(Boolean))];
  let signed = 0;
  let failed = 0;

  for (const certificateId of uniqueIds) {
    try {
      if (await signOnePendingCertificate(certificateId, actor)) {
        signed += 1;
      } else {
        failed += 1;
      }
    } catch (error) {
      failed += 1;
      await recordAudit({
        actor,
        action: "CERTIFICATE_SIGN",
        resourceType: "certificate",
        resourceId: certificateId,
        status: "ERROR",
        detail: error instanceof Error ? error.message : "Unknown signing error",
      });
    }
  }

  await recordAudit({
    actor,
    action: "CERTIFICATE_BATCH_SIGN",
    resourceType: "certificate",
    status: failed > 0 ? "ERROR" : "SUCCESS",
    detail: `Batch signing completed. Signed: ${signed}. Failed: ${failed}.`,
  });

  return { signed, failed };
}

export async function revokeCertificate(certificateId: string, reason: string, actor: AuditActor) {
  if (!can(actor.role, "REVOKE_CERTIFICATE")) {
    await recordAudit({
      actor,
      action: "PERMISSION_DENIED",
      resourceType: "certificate",
      resourceId: certificateId,
      status: "DENIED",
      detail: "Denied certificate revocation",
    });
    throw new Error("No tienes permisos para revocar certificados.");
  }

  const cleanReason = reason.trim();
  if (!cleanReason) throw new Error("El motivo de revocacion es obligatorio.");

  const certificate = await prisma.certificate.findUnique({ where: { id: certificateId } });
  if (!certificate || certificate.deletedAt) throw new Error("Certificado no encontrado.");
  if (certificate.status === "PENDING_SIGNATURE") throw new Error("Un certificado pendiente no requiere revocacion; puede eliminarse directamente.");

  const revoked = await prisma.certificate.update({
    where: { id: certificateId },
    data: {
      status: "REVOKED",
      revokedAt: new Date(),
      revokedByUserId: actor.id,
      revocationReason: cleanReason,
    },
  });

  await recordAudit({
    actor,
    action: "REVOKE_CERTIFICATE",
    resourceType: "certificate",
    resourceId: certificateId,
    status: "SUCCESS",
    detail: cleanReason,
  });

  return revoked;
}

export async function deleteCertificate(certificateId: string, actor: AuditActor) {
  if (!can(actor.role, "DELETE_CERTIFICATE")) {
    await recordAudit({
      actor,
      action: "PERMISSION_DENIED",
      resourceType: "certificate",
      resourceId: certificateId,
      status: "DENIED",
      detail: "Denied certificate deletion",
    });
    throw new Error("No tienes permisos para eliminar certificados.");
  }

  const certificate = await prisma.certificate.findUnique({ where: { id: certificateId } });
  if (!certificate || certificate.deletedAt) throw new Error("Certificado no encontrado.");
  if (certificate.status === "SIGNED" && !certificate.revokedAt) {
    await recordAudit({
      actor,
      action: "DELETE_CERTIFICATE",
      resourceType: "certificate",
      resourceId: certificateId,
      status: "DENIED",
      detail: "Signed certificate must be revoked before deletion",
    });
    throw new Error("Primero revoca el certificado firmado antes de eliminarlo.");
  }

  const deleted = await prisma.certificate.update({
    where: { id: certificateId },
    data: {
      status: "DELETED",
      deletedAt: new Date(),
      deletedByUserId: actor.id,
    },
  });

  await recordAudit({
    actor,
    action: "DELETE_CERTIFICATE",
    resourceType: "certificate",
    resourceId: certificateId,
    status: "SUCCESS",
    detail: `Soft delete certificate ${certificateId}`,
  });

  return deleted;
}
