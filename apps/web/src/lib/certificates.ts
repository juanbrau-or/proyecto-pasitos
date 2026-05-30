import { prisma } from "@/lib/db/prisma";
import { recordAudit, type AuditActor } from "@/lib/audit";
import { normalizeGrade, type CertificateBatchStudent, type GradeValue } from "@/lib/certificate-batch";
import { generateCertificatePdf, certificateVerificationUrl } from "@/lib/certificate-pdf";
import { canonicalJson, randomId, sha256Hex } from "@/lib/hash";
import { can } from "@/lib/rbac";
import { signPayload, verifyPayloadSignature } from "@/lib/signing-service";
import { certificatePdfStorageKey, writePrivateFile } from "@/lib/storage";
import type { CertificateStatus } from "@/types/domain";

interface CertificateInput {
  studentName: string;
  course: string;
  grade: string;
  issueDate: Date;
  expiresAt?: Date | null;
  observations?: string | null;
}

export interface CertificateSignFailure {
  certificateId: string;
  message: string;
}

type DateLike = Date | string;

interface CertificateCanonicalSource {
  id?: string;
  certificateId?: string;
  studentName: string;
  course: string;
  grade: GradeValue;
  issueDate: DateLike;
  expiresAt?: DateLike | null;
  createdByUserId?: string | null;
  issuedByUserId?: string | null;
  signedByUserId?: string | null;
  signedAt?: DateLike | null;
}

export interface CertificateCryptoVerification {
  found: boolean;
  valid: boolean;
  status:
    | "valid"
    | "invalid"
    | "not-found"
    | "deleted"
    | "revoked"
    | "rejected"
    | "pending-signature"
    | "missing-signature"
    | "legacy-missing-payload"
    | "canonical-payload-hash-mismatch"
    | "service-unavailable";
  fingerprint?: string | null;
  canonicalPayloadHashValid?: boolean;
  expectedCanonicalPayloadHash?: string;
  canonicalPayloadMatchesCurrentData?: boolean;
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
  rejectedAt?: Date | null;
  deletedAt?: Date | null;
}): CertificateStatus {
  if (certificate.deletedAt || certificate.status === "DELETED") return "DELETED";
  if (certificate.revokedAt || certificate.status === "REVOKED") return "REVOKED";
  if (certificate.rejectedAt || certificate.status === "REJECTED") return "REJECTED";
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
    REJECTED: "Rechazado",
    DELETED: "Eliminado",
    NOT_FOUND: "No encontrado",
  }[status];
}

function certificateId(input: CertificateCanonicalSource): string {
  const id = input.certificateId ?? input.id;
  if (!id) throw new Error("El ID del certificado es obligatorio para el payload canonico.");
  return id;
}

function isoDate(value: DateLike, fieldName: string): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new Error(`Fecha invalida en ${fieldName}.`);
  }
  return date.toISOString();
}

function normalizeCanonicalGrade(value: GradeValue): string {
  return Number(normalizeGrade(value)).toFixed(2);
}

function createdByUserId(input: CertificateCanonicalSource): string {
  const id = input.createdByUserId ?? input.issuedByUserId;
  if (!id) throw new Error("El creador del certificado es obligatorio para el payload canonico.");
  return id;
}

export function buildCertificateCanonicalContent(input: CertificateCanonicalSource) {
  return {
    version: "certificate-content-v1",
    certificateId: certificateId(input),
    studentName: input.studentName.trim(),
    course: input.course.trim(),
    grade: normalizeCanonicalGrade(input.grade),
    issueDate: isoDate(input.issueDate, "issueDate"),
    expiresAt: input.expiresAt ? isoDate(input.expiresAt, "expiresAt") : null,
    createdByUserId: createdByUserId(input),
  };
}

export function calculateCertificateContentHash(input: CertificateCanonicalSource): string {
  return sha256Hex(canonicalJson(buildCertificateCanonicalContent(input)));
}

export function buildCertificateCanonicalPayload(input: CertificateCanonicalSource): string {
  if (!input.signedByUserId) throw new Error("El firmante es obligatorio para el payload canonico.");
  if (!input.signedAt) throw new Error("La fecha de firma es obligatoria para el payload canonico.");

  return canonicalJson({
    version: "certificate-v1",
    certificateId: certificateId(input),
    studentName: input.studentName.trim(),
    course: input.course.trim(),
    grade: normalizeCanonicalGrade(input.grade),
    issueDate: isoDate(input.issueDate, "issueDate"),
    expiresAt: input.expiresAt ? isoDate(input.expiresAt, "expiresAt") : null,
    createdByUserId: createdByUserId(input),
    signedByUserId: input.signedByUserId,
    signedAt: isoDate(input.signedAt, "signedAt"),
  });
}

export function calculateCanonicalPayloadHash(canonicalPayload: string): string {
  return sha256Hex(canonicalPayload);
}

function payloadByteLength(canonicalPayload: string): number {
  return Buffer.byteLength(canonicalPayload, "utf8");
}

export async function signAndVerifyCertificatePayload(canonicalPayload: string) {
  const localPayloadHash = calculateCanonicalPayloadHash(canonicalPayload);
  const localPayloadBytes = payloadByteLength(canonicalPayload);
  const signed = await signPayload(canonicalPayload);
  if (signed.payload !== canonicalPayload) {
    throw new Error(
      [
        "El servicio de firma devolvio un payload distinto al enviado.",
        `signPayloadHash=${signed.payloadHash ?? "no-reportado"}`,
        `localPayloadHash=${localPayloadHash}`,
        `signPayloadBytes=${signed.payloadBytes ?? "no-reportado"}`,
        `localPayloadBytes=${localPayloadBytes}`,
        `mode=${signed.mode ?? "no-reportado"}`,
        `signingFingerprint=${signed.keyFingerprint ?? signed.fingerprint ?? "no-reportado"}`,
      ].join(" "),
    );
  }

  const verification = await verifyPayloadSignature(canonicalPayload, signed.signature);
  if (!verification.valid) {
    throw new Error(
      [
        "GPG immediate verification failed:",
        `mode=${verification.mode ?? signed.mode ?? "no-reportado"}`,
        `payloadHash=${localPayloadHash}`,
        `signPayloadHash=${signed.payloadHash ?? "no-reportado"}`,
        `verifyPayloadHash=${verification.payloadHash ?? "no-reportado"}`,
        `payloadBytes=${localPayloadBytes}`,
        `signPayloadBytes=${signed.payloadBytes ?? "no-reportado"}`,
        `verifyPayloadBytes=${verification.payloadBytes ?? "no-reportado"}`,
        `signingFingerprint=${signed.keyFingerprint ?? signed.fingerprint ?? "no-reportado"}`,
        `verificationFingerprint=${verification.fingerprint ?? "no-reportado"}`,
        `gpgStatus=${verification.status}`,
      ].join(" "),
    );
  }

  return signed;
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
  const grade = normalizeGrade(input.grade);
  if (!studentName || !course) {
    throw new Error("Nombre y curso son obligatorios.");
  }

  const id = randomId("cert");
  const contentHash = calculateCertificateContentHash({
    certificateId: id,
    studentName,
    course,
    grade,
    issueDate: input.issueDate,
    expiresAt: input.expiresAt ?? null,
    createdByUserId: actor.id,
  });
  const pdfStorageKey = certificatePdfStorageKey(id);
  let signed: Awaited<ReturnType<typeof signAndVerifyCertificatePayload>> | null = null;
  let signedAt: Date | null = null;
  let canonicalPayload: string | null = null;
  let canonicalPayloadHash: string | null = null;
  let storedContentHash = contentHash;

  if (actor.role === "ADMIN") {
    signedAt = new Date();
    canonicalPayload = buildCertificateCanonicalPayload({
      certificateId: id,
      studentName,
      course,
      grade,
      issueDate: input.issueDate,
      expiresAt: input.expiresAt ?? null,
      createdByUserId: actor.id,
      signedByUserId: actor.id,
      signedAt,
    });
    canonicalPayloadHash = calculateCanonicalPayloadHash(canonicalPayload);
    storedContentHash = canonicalPayloadHash;

    try {
      signed = await signAndVerifyCertificatePayload(canonicalPayload);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown certificate signing error";
      await recordAudit({
        actor,
        action: "CERTIFICATE_SIGN",
        resourceType: "certificate",
        resourceId: id,
        status: "ERROR",
        detail: `Automatic ADMIN signing failed: ${message}`,
      });
      throw new Error(`No fue posible firmar el certificado con GPG: ${message}`);
    }
  }

  const certificate = await prisma.certificate.create({
    data: {
      id,
      studentName,
      course,
      grade,
      issueDate: input.issueDate,
      expiresAt: input.expiresAt ?? null,
      contentHash: storedContentHash,
      canonicalPayload,
      canonicalPayloadHash,
      signature: signed?.signature ?? null,
      signatureAlgorithm: signed ? "GPG" : null,
      signingKeyId: signed?.keyFingerprint ?? null,
      signedByUserId: signed ? actor.id : null,
      signedAt,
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
  students: CertificateBatchStudent[];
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

  const students = input.students
    .map((student) => ({
      studentName: student.studentName.trim(),
      grade: normalizeGrade(student.grade),
    }))
    .filter((student) => student.studentName);

  if (!input.course.trim() || students.length === 0) {
    throw new Error("Curso y al menos una persona con calificacion son obligatorios.");
  }

  const certificates = [];
  for (const student of students) {
    certificates.push(
      await issueCertificate(
        {
          studentName: student.studentName,
          course: input.course,
          grade: student.grade,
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
    certificate.status === "REJECTED" ||
    certificate.revokedAt ||
    certificate.rejectedAt ||
    !certificate.signature ||
    !certificate.signatureAlgorithm ||
    !certificate.signedAt ||
    !certificate.canonicalPayload ||
    !certificate.canonicalPayloadHash
  ) {
    return null;
  }

  const pdf = await generateCertificatePdf(certificate);
  await writePrivateFile(certificate.pdfStorageKey, pdf);
  return pdf;
}

export async function verifyCertificateCryptography(certificateId: string) {
  const certificate = await prisma.certificate.findUnique({ where: { id: certificateId } });
  if (!certificate) return { found: false as const, valid: false, status: "not-found" } satisfies CertificateCryptoVerification;
  if (certificate.deletedAt || certificate.status === "DELETED") {
    return { found: false as const, valid: false, status: "deleted" } satisfies CertificateCryptoVerification;
  }
  if (certificate.status === "REVOKED" || certificate.revokedAt) {
    return { found: true as const, valid: false, status: "revoked" } satisfies CertificateCryptoVerification;
  }
  if (certificate.status === "REJECTED" || certificate.rejectedAt) {
    return { found: true as const, valid: false, status: "rejected" } satisfies CertificateCryptoVerification;
  }
  if (certificate.status === "PENDING_SIGNATURE") {
    return { found: true as const, valid: false, status: "pending-signature" } satisfies CertificateCryptoVerification;
  }
  if (!certificate.signature) {
    return { found: true as const, valid: false, status: "missing-signature" } satisfies CertificateCryptoVerification;
  }
  if (!certificate.canonicalPayload || !certificate.canonicalPayloadHash) {
    return { found: true as const, valid: false, status: "legacy-missing-payload" } satisfies CertificateCryptoVerification;
  }

  const expectedCanonicalPayloadHash = calculateCanonicalPayloadHash(certificate.canonicalPayload);
  if (expectedCanonicalPayloadHash !== certificate.canonicalPayloadHash) {
    return {
      found: true as const,
      valid: false,
      status: "canonical-payload-hash-mismatch",
      canonicalPayloadHashValid: false,
      expectedCanonicalPayloadHash,
    } satisfies CertificateCryptoVerification;
  }

  let canonicalPayloadMatchesCurrentData: boolean | undefined;
  if (certificate.signedAt && certificate.signedByUserId) {
    try {
      canonicalPayloadMatchesCurrentData =
        buildCertificateCanonicalPayload(certificate) === certificate.canonicalPayload;
    } catch {
      canonicalPayloadMatchesCurrentData = false;
    }
  }

  try {
    const verification = await verifyPayloadSignature(certificate.canonicalPayload, certificate.signature);
    return {
      found: true as const,
      valid: verification.valid,
      status: verification.valid ? "valid" : "invalid",
      fingerprint: verification.fingerprint,
      canonicalPayloadHashValid: true,
      canonicalPayloadMatchesCurrentData,
    } satisfies CertificateCryptoVerification;
  } catch {
    return {
      found: true as const,
      valid: false,
      status: "service-unavailable",
      canonicalPayloadHashValid: true,
      canonicalPayloadMatchesCurrentData,
    } satisfies CertificateCryptoVerification;
  }
}

async function signOnePendingCertificate(certificateId: string, actor: AuditActor): Promise<{ ok: true } | { ok: false; message: string }> {
  const certificate = await prisma.certificate.findUnique({ where: { id: certificateId } });
  if (!certificate || certificate.deletedAt) {
    const message = "Certificate not found for signing";
    await recordAudit({
      actor,
      action: "CERTIFICATE_SIGN",
      resourceType: "certificate",
      resourceId: certificateId,
      status: "ERROR",
      detail: message,
    });
    return { ok: false, message };
  }

  if (certificate.status !== "PENDING_SIGNATURE") {
    const message = `Certificate is not pending signature: ${certificate.status}`;
    await recordAudit({
      actor,
      action: "CERTIFICATE_SIGN",
      resourceType: "certificate",
      resourceId: certificateId,
      status: "ERROR",
      detail: message,
    });
    return { ok: false, message };
  }

  const signedAt = new Date();
  const canonicalPayload = buildCertificateCanonicalPayload({
    ...certificate,
    createdByUserId: certificate.createdByUserId ?? certificate.issuedByUserId,
    signedByUserId: actor.id,
    signedAt,
  });
  const canonicalPayloadHash = calculateCanonicalPayloadHash(canonicalPayload);
  const signed = await signAndVerifyCertificatePayload(canonicalPayload);

  const updated = await prisma.certificate.update({
    where: { id: certificate.id },
    data: {
      contentHash: canonicalPayloadHash,
      canonicalPayload,
      canonicalPayloadHash,
      signature: signed.signature,
      signatureAlgorithm: "GPG",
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

  return { ok: true };
}

export async function signPendingCertificates(
  certificateIds: string[],
  actor: AuditActor,
): Promise<{ signed: number; failed: number; errors: CertificateSignFailure[] }> {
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
  const errors: CertificateSignFailure[] = [];

  for (const certificateId of uniqueIds) {
    try {
      const result = await signOnePendingCertificate(certificateId, actor);
      if (result.ok) {
        signed += 1;
      } else {
        failed += 1;
        errors.push({ certificateId, message: result.message });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown signing error";
      failed += 1;
      errors.push({ certificateId, message });
      await recordAudit({
        actor,
        action: "CERTIFICATE_SIGN",
        resourceType: "certificate",
        resourceId: certificateId,
        status: "ERROR",
        detail: message,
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

  return { signed, failed, errors };
}

export async function rejectCertificate(certificateId: string, reason: string, actor: AuditActor) {
  if (!can(actor.role, "REJECT_CERTIFICATE")) {
    await recordAudit({
      actor,
      action: "PERMISSION_DENIED",
      resourceType: "certificate",
      resourceId: certificateId,
      status: "DENIED",
      detail: "Denied certificate rejection",
    });
    throw new Error("No tienes permisos para rechazar certificados.");
  }

  const cleanReason = reason.trim();
  if (!cleanReason) throw new Error("El motivo de rechazo es obligatorio.");

  const certificate = await prisma.certificate.findUnique({ where: { id: certificateId } });
  if (!certificate || certificate.deletedAt) throw new Error("Certificado no encontrado.");
  if (certificate.status !== "PENDING_SIGNATURE") {
    await recordAudit({
      actor,
      action: "REJECT_CERTIFICATE",
      resourceType: "certificate",
      resourceId: certificateId,
      status: "DENIED",
      detail: `Certificate is not pending signature: ${certificate.status}`,
    });
    throw new Error("Solo se pueden rechazar certificados pendientes de firma.");
  }

  const rejected = await prisma.certificate.update({
    where: { id: certificateId },
    data: {
      status: "REJECTED",
      rejectedAt: new Date(),
      rejectedByUserId: actor.id,
      rejectionReason: cleanReason,
    },
  });

  await recordAudit({
    actor,
    action: "REJECT_CERTIFICATE",
    resourceType: "certificate",
    resourceId: certificateId,
    status: "SUCCESS",
    detail: cleanReason,
  });

  return rejected;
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
  if (certificate.status === "REJECTED") throw new Error("Un certificado rechazado no puede revocarse porque nunca fue firmado.");
  if (!certificate.signature) throw new Error("Solo se pueden revocar certificados firmados.");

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
