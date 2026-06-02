import { prisma } from "@/lib/db/prisma";
import { recordAudit, type AuditActor } from "@/lib/audit";
import {
  normalizeCertificateResult,
  normalizeCurp,
  normalizeEmail,
  normalizeGrade,
  validateCurp,
  validateEmail,
  type CertificateBatchStudent,
  type CertificateResult,
  type GradeValue,
} from "@/lib/certificate-batch";
import { generateCertificatePdf, certificateVerificationUrl } from "@/lib/certificate-pdf";
import { canonicalJson, sha256Hex } from "@/lib/hash";
import { formatCertificateStatus } from "@/lib/format";
import { can } from "@/lib/rbac";
import { signPayload, verifyPayloadSignature } from "@/lib/signing-service";
import { certificatePdfStorageKey, writePrivateFile } from "@/lib/storage";
import type { CertificateStatus } from "@/types/domain";
import { randomBytes } from "crypto";

interface CertificateInput {
  firstName: string;
  lastName: string;
  birthDate: Date;
  curp: string;
  email: string;
  course: string;
  courseStartDate: Date;
  courseEndDate: Date;
  grade: string;
  result: CertificateResult | string;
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
  firstName?: string | null;
  lastName?: string | null;
  birthDate?: DateLike | null;
  curp?: string | null;
  email?: string | null;
  course: string;
  courseStartDate?: DateLike | null;
  courseEndDate?: DateLike | null;
  grade: GradeValue;
  result?: string | null;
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

export class DuplicateCertificateError extends Error {
  constructor(message = "Ya existe un certificado vigente o pendiente para esta persona en este curso. Si necesitas corregirlo, primero revoca o rechaza el certificado anterior.") {
    super(message);
    this.name = "DuplicateCertificateError";
  }
}

function normalizeText(value: FormDataEntryValue | string | null | undefined): string {
  return String(value ?? "").trim();
}

export function parseDateInput(value: FormDataEntryValue | string | null | undefined): Date {
  const text = normalizeText(value);
  if (!text) throw new Error("La fecha es obligatoria.");
  return parseIsoDateOnly(text, "fecha");
}

export function parseOptionalDateInput(value: FormDataEntryValue | string | null | undefined): Date | null {
  const text = normalizeText(value);
  if (!text) return null;
  return parseIsoDateOnly(text, "fecha opcional");
}

function parseIsoDateOnly(text: string, fieldName: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) throw new Error(`${fieldName} debe usar formato YYYY-MM-DD.`);
  const date = new Date(`${text}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== text) {
    throw new Error(`${fieldName} no es válida.`);
  }
  return date;
}

function normalizePersonText(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

function normalizeComparable(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function fullName(firstName: string, lastName: string): string {
  return `${normalizePersonText(firstName)} ${normalizePersonText(lastName)}`.trim();
}

function normalizedResult(value: string | null | undefined): CertificateResult {
  return normalizeCertificateResult(value ?? "PENDIENTE");
}

function identityFields(input: CertificateCanonicalSource) {
  const firstName = normalizePersonText(input.firstName ?? input.studentName.split(" ").slice(0, 1).join(" "));
  const lastName = normalizePersonText(input.lastName ?? input.studentName.split(" ").slice(1).join(" "));
  return {
    firstName,
    lastName,
    birthDate: input.birthDate ? isoDate(input.birthDate, "birthDate") : null,
    curp: input.curp ? normalizeCurp(input.curp) : null,
    email: input.email ? normalizeEmail(input.email) : null,
  };
}

function courseDateFields(input: CertificateCanonicalSource) {
  return {
    courseStartDate: input.courseStartDate ? isoDate(input.courseStartDate, "courseStartDate") : null,
    courseEndDate: input.courseEndDate ? isoDate(input.courseEndDate, "courseEndDate") : null,
  };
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
  return formatCertificateStatus(status);
}

const certificateIdAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateCertificateIdCandidate(): string {
  const bytes = randomBytes(16);
  return Array.from(bytes, (byte) => certificateIdAlphabet[byte & 31]).join("");
}

export async function generateCertificateId(): Promise<string> {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const id = generateCertificateIdCandidate();
    const existing = await prisma.certificate.findUnique({ where: { id }, select: { id: true } });
    if (!existing) return id;
  }
  throw new Error("No fue posible generar un folio único de certificado.");
}

function certificateId(input: CertificateCanonicalSource): string {
  const id = input.certificateId ?? input.id;
  if (!id) throw new Error("El ID del certificado es obligatorio para el payload canónico.");
  return id;
}

function isoDate(value: DateLike, fieldName: string): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new Error(`Fecha inválida en ${fieldName}.`);
  }
  return date.toISOString();
}

function normalizeCanonicalGrade(value: GradeValue): string {
  return Number(normalizeGrade(value)).toFixed(2);
}

function createdByUserId(input: CertificateCanonicalSource): string {
  const id = input.createdByUserId ?? input.issuedByUserId;
  if (!id) throw new Error("El creador del certificado es obligatorio para el payload canónico.");
  return id;
}

export function buildCertificateCanonicalContent(input: CertificateCanonicalSource) {
  const identity = identityFields(input);
  const courseDates = courseDateFields(input);
  return {
    version: "certificate-content-v2",
    certificateId: certificateId(input),
    studentName: input.studentName.trim(),
    firstName: identity.firstName,
    lastName: identity.lastName,
    birthDate: identity.birthDate,
    curp: identity.curp,
    email: identity.email,
    course: input.course.trim(),
    courseStartDate: courseDates.courseStartDate,
    courseEndDate: courseDates.courseEndDate,
    grade: normalizeCanonicalGrade(input.grade),
    result: normalizedResult(input.result),
    issueDate: isoDate(input.issueDate, "issueDate"),
    expiresAt: input.expiresAt ? isoDate(input.expiresAt, "expiresAt") : null,
    createdByUserId: createdByUserId(input),
  };
}

export function calculateCertificateContentHash(input: CertificateCanonicalSource): string {
  return sha256Hex(canonicalJson(buildCertificateCanonicalContent(input)));
}

export function buildCertificateCanonicalPayload(input: CertificateCanonicalSource): string {
  if (!input.signedByUserId) throw new Error("El firmante es obligatorio para el payload canónico.");
  if (!input.signedAt) throw new Error("La fecha de firma es obligatoria para el payload canónico.");
  const identity = identityFields(input);
  const courseDates = courseDateFields(input);

  return canonicalJson({
    version: "certificate-v2",
    certificateId: certificateId(input),
    studentName: input.studentName.trim(),
    firstName: identity.firstName,
    lastName: identity.lastName,
    birthDate: identity.birthDate,
    curp: identity.curp,
    email: identity.email,
    course: input.course.trim(),
    courseStartDate: courseDates.courseStartDate,
    courseEndDate: courseDates.courseEndDate,
    grade: normalizeCanonicalGrade(input.grade),
    result: normalizedResult(input.result),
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
        "El servicio de firma devolvió un payload distinto al enviado.",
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

function normalizeCertificateInput(input: CertificateInput) {
  const firstName = normalizePersonText(input.firstName);
  const lastName = normalizePersonText(input.lastName);
  const studentName = fullName(firstName, lastName);
  const course = normalizePersonText(input.course);
  const curp = validateCurp(input.curp);
  const email = validateEmail(input.email);
  const grade = normalizeGrade(input.grade);
  const result = normalizeCertificateResult(input.result);

  if (!firstName || !lastName || !studentName) throw new Error("Nombre(s) y apellido(s) son obligatorios.");
  if (!course) throw new Error("Curso o programa es obligatorio.");
  if (!curp.ok) throw new Error(curp.message);
  if (!email.ok) throw new Error(email.message);
  if (!(input.birthDate instanceof Date) || Number.isNaN(input.birthDate.getTime())) throw new Error("Fecha de nacimiento inválida.");
  if (!(input.courseStartDate instanceof Date) || Number.isNaN(input.courseStartDate.getTime())) throw new Error("Fecha de inicio inválida.");
  if (!(input.courseEndDate instanceof Date) || Number.isNaN(input.courseEndDate.getTime())) throw new Error("Fecha de término inválida.");
  if (input.courseEndDate.getTime() < input.courseStartDate.getTime()) {
    throw new Error("La fecha de término debe ser posterior o igual a la fecha de inicio.");
  }
  if (!(input.issueDate instanceof Date) || Number.isNaN(input.issueDate.getTime())) throw new Error("Fecha de emisión inválida.");

  return {
    firstName,
    lastName,
    studentName,
    birthDate: input.birthDate,
    curp: curp.curp,
    email: email.email,
    course,
    courseStartDate: input.courseStartDate,
    courseEndDate: input.courseEndDate,
    grade,
    result,
    issueDate: input.issueDate,
    expiresAt: input.expiresAt ?? input.courseEndDate,
  };
}

function isBlockingDuplicate(certificate: {
  status: string;
  expiresAt: Date | null;
  revokedAt: Date | null;
  rejectedAt: Date | null;
  deletedAt: Date | null;
}): boolean {
  if (certificate.deletedAt || certificate.revokedAt || certificate.rejectedAt) return false;
  if (certificate.status === "PENDING_SIGNATURE") return true;
  if (certificate.status !== "SIGNED") return false;
  return !certificate.expiresAt || certificate.expiresAt.getTime() >= Date.now();
}

async function assertNoActiveDuplicateCertificate(input: ReturnType<typeof normalizeCertificateInput>): Promise<void> {
  const candidates = await prisma.certificate.findMany({
    where: {
      deletedAt: null,
      status: { in: ["SIGNED", "PENDING_SIGNATURE"] },
      OR: [
        { curp: input.curp },
        {
          firstName: input.firstName,
          lastName: input.lastName,
          birthDate: input.birthDate,
        },
      ],
    },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      birthDate: true,
      curp: true,
      course: true,
      status: true,
      expiresAt: true,
      revokedAt: true,
      rejectedAt: true,
      deletedAt: true,
    },
  });

  const courseKey = normalizeComparable(input.course);
  const firstNameKey = normalizeComparable(input.firstName);
  const lastNameKey = normalizeComparable(input.lastName);
  const duplicate = candidates.find((certificate) => {
    if (normalizeComparable(certificate.course) !== courseKey) return false;
    const curpMatches = certificate.curp ? normalizeCurp(certificate.curp) === input.curp : false;
    const fallbackMatches =
      normalizeComparable(certificate.firstName ?? "") === firstNameKey &&
      normalizeComparable(certificate.lastName ?? "") === lastNameKey &&
      certificate.birthDate?.toISOString().slice(0, 10) === input.birthDate.toISOString().slice(0, 10);
    return (curpMatches || fallbackMatches) && isBlockingDuplicate(certificate);
  });

  if (duplicate) throw new DuplicateCertificateError();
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

  const normalized = normalizeCertificateInput(input);
  await assertNoActiveDuplicateCertificate(normalized);

  const id = await generateCertificateId();
  const contentHash = calculateCertificateContentHash({
    certificateId: id,
    studentName: normalized.studentName,
    firstName: normalized.firstName,
    lastName: normalized.lastName,
    birthDate: normalized.birthDate,
    curp: normalized.curp,
    email: normalized.email,
    course: normalized.course,
    courseStartDate: normalized.courseStartDate,
    courseEndDate: normalized.courseEndDate,
    grade: normalized.grade,
    result: normalized.result,
    issueDate: normalized.issueDate,
    expiresAt: normalized.expiresAt,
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
      studentName: normalized.studentName,
      firstName: normalized.firstName,
      lastName: normalized.lastName,
      birthDate: normalized.birthDate,
      curp: normalized.curp,
      email: normalized.email,
      course: normalized.course,
      courseStartDate: normalized.courseStartDate,
      courseEndDate: normalized.courseEndDate,
      grade: normalized.grade,
      result: normalized.result,
      issueDate: normalized.issueDate,
      expiresAt: normalized.expiresAt,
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
      studentName: normalized.studentName,
      firstName: normalized.firstName,
      lastName: normalized.lastName,
      birthDate: normalized.birthDate,
      curp: normalized.curp,
      email: normalized.email,
      course: normalized.course,
      courseStartDate: normalized.courseStartDate,
      courseEndDate: normalized.courseEndDate,
      grade: normalized.grade,
      result: normalized.result,
      issueDate: normalized.issueDate,
      expiresAt: normalized.expiresAt,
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
    detail: signed ? `Issued and signed for ${normalized.studentName}` : `Created pending signature for ${normalized.studentName}`,
  });

  return certificate;
}

export async function issueBatchCertificates(input: {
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
      ...student,
      firstName: student.firstName.trim(),
      lastName: student.lastName.trim(),
      course: student.course.trim(),
      grade: normalizeGrade(student.grade),
      result: normalizeCertificateResult(student.result),
    }))
    .filter((student) => student.firstName && student.lastName && student.course);

  if (students.length === 0) {
    throw new Error("El lote requiere al menos una persona con los campos completos.");
  }

  const certificates = [];
  for (const student of students) {
    certificates.push(
      await issueCertificate(
        {
          firstName: student.firstName,
          lastName: student.lastName,
          birthDate: parseDateInput(student.birthDate),
          curp: student.curp,
          email: student.email,
          course: student.course,
          courseStartDate: parseDateInput(student.courseStartDate),
          courseEndDate: parseDateInput(student.courseEndDate),
          grade: student.grade,
          result: student.result,
          issueDate: parseDateInput(student.issueDate),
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
  if (!cleanReason) throw new Error("El motivo de revocación es obligatorio.");

  const certificate = await prisma.certificate.findUnique({ where: { id: certificateId } });
  if (!certificate || certificate.deletedAt) throw new Error("Certificado no encontrado.");
  if (certificate.status === "PENDING_SIGNATURE") throw new Error("Un certificado pendiente no requiere revocación; puede eliminarse directamente.");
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
