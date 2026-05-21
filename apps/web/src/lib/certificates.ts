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

export function certificateStatus(certificate: { expiresAt: Date | null; revokedAt?: Date | null }): CertificateStatus {
  if (certificate.revokedAt) return "REVOKED";
  if (certificate.expiresAt && certificate.expiresAt.getTime() < Date.now()) return "EXPIRED";
  return "VALID";
}

export function certificateStatusLabel(status: CertificateStatus): string {
  return {
    VALID: "Valido",
    EXPIRED: "Vencido",
    REVOKED: "Revocado",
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

async function getInstitutionalSignerId(fallbackUserId: string): Promise<string> {
  const admin = await prisma.user.findFirst({
    where: { role: "ADMIN", active: true },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  return admin?.id ?? fallbackUserId;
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
  const signed = await signPayload(payload);
  const signedByUserId = await getInstitutionalSignerId(actor.id);
  const pdfStorageKey = certificatePdfStorageKey(id);

  const certificate = await prisma.certificate.create({
    data: {
      id,
      studentName,
      course,
      issueDate: input.issueDate,
      expiresAt: input.expiresAt ?? null,
      contentHash,
      signature: signed.signature,
      signatureAlgorithm: signed.algorithm,
      signingKeyId: signed.keyFingerprint,
      signedByUserId,
      signedAt: new Date(signed.signedAt),
      issuedByUserId: actor.id,
      pdfStorageKey,
      qrCodeUrl: certificateVerificationUrl(id),
    },
  });

  const pdf = await generateCertificatePdf(certificate);
  await writePrivateFile(pdfStorageKey, pdf);

  await recordAudit({
    actor,
    action: "CERTIFICATE_ISSUE",
    resourceType: "certificate",
    resourceId: id,
    status: "SUCCESS",
    detail: `Issued for ${studentName}`,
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
  if (!certificate) return { found: false as const, valid: false, status: "not-found" };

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
