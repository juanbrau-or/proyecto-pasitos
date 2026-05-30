import { PrismaClient } from "@prisma/client";
import { createCipheriv, randomBytes, scryptSync, createHash } from "crypto";
import { mkdir, writeFile } from "fs/promises";
import path from "path";

const prisma = new PrismaClient();
function randomId(prefix) {
  return `${prefix}_${randomBytes(8).toString("hex")}`;
}

function canonicalJson(value) {
  return JSON.stringify(sortObject(value));
}

function sortObject(value) {
  if (Array.isArray(value)) return value.map(sortObject);
  if (value !== null && typeof value === "object") {
    return Object.keys(value)
      .sort()
      .reduce((acc, key) => {
        acc[key] = sortObject(value[key]);
        return acc;
      }, {});
  }
  return value;
}

function sha256Hex(value) {
  return createHash("sha256").update(value).digest("hex");
}

function normalizeGrade(value) {
  const numeric = Number(String(value).trim());
  if (!Number.isFinite(numeric) || numeric < 0 || numeric > 100) throw new Error(`Invalid grade: ${value}`);
  return numeric.toFixed(2).replace(/\.?0+$/, "");
}

function normalizeCanonicalGrade(value) {
  return Number(normalizeGrade(value)).toFixed(2);
}

function hashPassword(password) {
  const salt = randomBytes(16).toString("base64url");
  const hash = scryptSync(password, salt, 64).toString("base64url");
  return `scrypt$${salt}$${hash}`;
}

function dateFromToday(days) {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + days);
  return date;
}

function certificateContent(certificateId, studentName, course, grade, issueDate, expiresAt, createdByUserId) {
  return {
    version: "certificate-content-v1",
    certificateId,
    studentName: studentName.trim(),
    course: course.trim(),
    grade: normalizeCanonicalGrade(grade),
    issueDate: issueDate.toISOString(),
    expiresAt: expiresAt ? expiresAt.toISOString() : null,
    createdByUserId,
  };
}

function certificateCanonicalPayload({ id, studentName, course, grade, issueDate, expiresAt, createdByUserId, signedByUserId, signedAt }) {
  return canonicalJson({
    version: "certificate-v1",
    certificateId: id,
    studentName: studentName.trim(),
    course: course.trim(),
    grade: normalizeCanonicalGrade(grade),
    issueDate: issueDate.toISOString(),
    expiresAt: expiresAt ? expiresAt.toISOString() : null,
    createdByUserId,
    signedByUserId,
    signedAt: signedAt.toISOString(),
  });
}

function signingServiceConfig() {
  return {
    serviceUrl: (process.env.SIGNING_SERVICE_URL ?? "http://127.0.0.1:8001").replace(/\/$/, ""),
    token: process.env.SIGNING_SERVICE_TOKEN ?? "dev-internal-token",
  };
}

function documentPayload(documentId, title, content, contentHash) {
  return { documentId, title, contentHash, content };
}

async function signPayload(payload) {
  const { serviceUrl, token } = signingServiceConfig();
  const canonical = typeof payload === "string" ? payload : canonicalJson(payload);

  try {
    const response = await fetch(`${serviceUrl}/sign`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-signing-token": token,
      },
      body: JSON.stringify({ payload: canonical }),
      signal: AbortSignal.timeout(5000),
    });
    if (response.ok) return response.json();
    console.warn(`Signing service returned HTTP ${response.status}; demo record will not be marked as signed.`);
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown error";
    console.warn(`Signing service unavailable (${message}); demo record will not be marked as signed.`);
  }

  return null;
}

async function verifyPayloadSignature(payload, signature) {
  const { serviceUrl, token } = signingServiceConfig();
  const canonical = typeof payload === "string" ? payload : canonicalJson(payload);
  const response = await fetch(`${serviceUrl}/verify-signature`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-signing-token": token,
    },
    body: JSON.stringify({ payload: canonical, signature }),
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`Signature verification failed with HTTP ${response.status}`);
  return response.json();
}

async function signCertificatePayload(canonicalPayload) {
  const signed = await signPayload(canonicalPayload);
  if (!signed) return null;
  if (signed.payload !== canonicalPayload) {
    console.warn("Signing service returned a different payload; demo record will not be marked as signed.");
    return null;
  }

  try {
    const verification = await verifyPayloadSignature(canonicalPayload, signed.signature);
    if (!verification.valid) {
      console.warn(`Generated demo signature did not verify (${verification.status}); demo record will not be marked as signed.`);
      return null;
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown verification error";
    console.warn(`Could not verify generated demo signature (${message}); demo record will not be marked as signed.`);
    return null;
  }

  return signed;
}

function storageRoot() {
  return path.resolve(process.cwd(), process.env.PASITOS_STORAGE_ROOT ?? "../../storage/private");
}

function encryptBuffer(buffer) {
  const key = scryptSync(process.env.ENCRYPTION_KEY ?? "dev-only-pasitos-file-key-change-me", "pasitos-secure-files-v1", 32);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(buffer), cipher.final()]);
  return {
    encrypted,
    ivBase64: iv.toString("base64"),
    authTagBase64: cipher.getAuthTag().toString("base64"),
  };
}

async function createCertificate({ id, studentName, course, grade, issueDate, expiresAt, actorId, signerId, signed = true, revoked = false, rejected = false }) {
  const normalizedGrade = normalizeGrade(grade);
  const content = certificateContent(id, studentName, course, normalizedGrade, issueDate, expiresAt, actorId);
  const contentHash = sha256Hex(canonicalJson(content));
  const shouldSign = signed && !rejected;
  const signedAt = shouldSign ? new Date() : null;
  const canonicalPayload = signedAt
    ? certificateCanonicalPayload({ id, studentName, course, grade: normalizedGrade, issueDate, expiresAt, createdByUserId: actorId, signedByUserId: signerId, signedAt })
    : null;
  const canonicalPayloadHash = canonicalPayload ? sha256Hex(canonicalPayload) : null;
  const signedPayload = canonicalPayload ? await signCertificatePayload(canonicalPayload) : null;
  const hasSignature = Boolean(signedPayload);
  const status = rejected ? "REJECTED" : revoked && hasSignature ? "REVOKED" : hasSignature ? "SIGNED" : "PENDING_SIGNATURE";
  const storedCanonicalPayload = hasSignature ? canonicalPayload : null;
  const storedCanonicalPayloadHash = hasSignature ? canonicalPayloadHash : null;
  const storedContentHash = storedCanonicalPayloadHash ?? contentHash;
  return prisma.certificate.create({
    data: {
      id,
      studentName,
      course,
      grade: normalizedGrade,
      issueDate,
      expiresAt,
      contentHash: storedContentHash,
      canonicalPayload: storedCanonicalPayload,
      canonicalPayloadHash: storedCanonicalPayloadHash,
      signature: signedPayload?.signature ?? null,
      signatureAlgorithm: signedPayload ? "GPG" : null,
      signingKeyId: signedPayload?.keyFingerprint ?? null,
      signedByUserId: hasSignature ? signerId : null,
      signedAt: hasSignature ? signedAt : null,
      issuedByUserId: actorId,
      createdByUserId: actorId,
      status,
      pdfStorageKey: `certificates/pasitos-certificado-${id}.pdf`,
      qrCodeUrl: `${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"}/verify/${id}`,
      revokedAt: status === "REVOKED" ? dateFromToday(-1) : null,
      revokedByUserId: status === "REVOKED" ? signerId : null,
      revocationReason: status === "REVOKED" ? "Revocado en datos demo para probar el flujo publico." : null,
      rejectedAt: rejected ? dateFromToday(-1) : null,
      rejectedByUserId: rejected ? signerId : null,
      rejectionReason: rejected ? "Rechazado en datos demo para probar el flujo publico." : null,
    },
  });
}

async function main() {
  await prisma.auditLog.deleteMany();
  await prisma.secureFile.deleteMany();
  await prisma.secureFolder.deleteMany();
  await prisma.document.deleteMany();
  await prisma.certificate.deleteMany();
  await prisma.user.deleteMany();

  const demoUsers = [
    { id: "user_admin1", name: "Admin Pasitos 1", email: "admin1@pasitos.local", password: "pasitos-admin-1", role: "ADMIN" },
    { id: "user_admin2", name: "Admin Pasitos 2", email: "admin2@pasitos.local", password: "pasitos-admin-2", role: "ADMIN" },
    { id: "user_admin3", name: "Admin Pasitos 3", email: "admin3@pasitos.local", password: "pasitos-admin-3", role: "ADMIN" },
    { id: "user_staff1", name: "Staff Pasitos 1", email: "staff1@pasitos.local", password: "pasitos-staff-1", role: "STAFF" },
    { id: "user_staff2", name: "Staff Pasitos 2", email: "staff2@pasitos.local", password: "pasitos-staff-2", role: "STAFF" },
    { id: "user_staff3", name: "Staff Pasitos 3", email: "staff3@pasitos.local", password: "pasitos-staff-3", role: "STAFF" },
    { id: "user_lector1", name: "Lector Pasitos 1", email: "lector1@pasitos.local", password: "pasitos-lector-1", role: "LECTOR" },
    { id: "user_lector2", name: "Lector Pasitos 2", email: "lector2@pasitos.local", password: "pasitos-lector-2", role: "LECTOR" },
    { id: "user_lector3", name: "Lector Pasitos 3", email: "lector3@pasitos.local", password: "pasitos-lector-3", role: "LECTOR" },
  ];

  const createdUsers = new Map();
  for (const demoUser of demoUsers) {
    const user = await prisma.user.create({
      data: {
        id: demoUser.id,
        name: demoUser.name,
        email: demoUser.email,
        passwordHash: hashPassword(demoUser.password),
        role: demoUser.role,
      },
    });
    createdUsers.set(demoUser.id, user);
  }

  const admin = createdUsers.get("user_admin1");
  const admin2 = createdUsers.get("user_admin2");
  const admin3 = createdUsers.get("user_admin3");
  const staff = createdUsers.get("user_staff1");
  const staff2 = createdUsers.get("user_staff2");
  const staff3 = createdUsers.get("user_staff3");
  const lector = createdUsers.get("user_lector1");

  await createCertificate({
    id: "cert_demo_vigente_ana",
    studentName: "Ana Lopez",
    course: "Lectoescritura inicial",
    grade: 95,
    issueDate: dateFromToday(-30),
    expiresAt: dateFromToday(335),
    actorId: staff.id,
    signerId: admin.id,
  });
  await createCertificate({
    id: "cert_demo_vencido_carlos",
    studentName: "Carlos Ramirez",
    course: "Apoyo escolar comunitario",
    grade: 88,
    issueDate: dateFromToday(-450),
    expiresAt: dateFromToday(-80),
    actorId: staff2.id,
    signerId: admin2.id,
  });
  await createCertificate({
    id: "cert_demo_sin_vencimiento_maria",
    studentName: "Maria Torres",
    course: "Taller de salud preventiva",
    grade: 100,
    issueDate: dateFromToday(-10),
    expiresAt: null,
    actorId: admin3.id,
    signerId: admin3.id,
  });
  await createCertificate({
    id: "cert_demo_pendiente_lucia",
    studentName: "Lucia Herrera",
    course: "Acompanamiento familiar",
    grade: 91.5,
    issueDate: dateFromToday(-3),
    expiresAt: dateFromToday(180),
    actorId: staff2.id,
    signerId: admin.id,
    signed: false,
  });
  await createCertificate({
    id: "cert_demo_revocado_jorge",
    studentName: "Jorge Medina",
    course: "Primeros auxilios comunitarios",
    grade: 93.25,
    issueDate: dateFromToday(-60),
    expiresAt: dateFromToday(120),
    actorId: staff3.id,
    signerId: admin2.id,
    revoked: true,
  });
  await createCertificate({
    id: "cert_demo_rechazado_pedro",
    studentName: "Pedro Santos",
    course: "Acompanamiento familiar",
    grade: 72,
    issueDate: dateFromToday(-5),
    expiresAt: dateFromToday(180),
    actorId: staff3.id,
    signerId: admin3.id,
    signed: false,
    rejected: true,
  });

  const signedDocId = "doc_demo_signed";
  const signedDocTitle = "Constancia de colaboracion";
  const signedDocContent = "Documento institucional demo para acreditar una colaboracion comunitaria.";
  const signedDocHash = sha256Hex(canonicalJson({ documentId: signedDocId, title: signedDocTitle, content: signedDocContent }));
  const signedDocSignature = await signPayload(documentPayload(signedDocId, signedDocTitle, signedDocContent, signedDocHash));
  const signedDocStatus = signedDocSignature ? "SIGNED" : "PENDING_SIGNATURE";

  await prisma.document.createMany({
    data: [
      {
        id: "doc_demo_pending",
        title: "Carta pendiente de firma",
        content: "Carta institucional pendiente de firma criptografica por ADMIN.",
        status: "PENDING_SIGNATURE",
        contentHash: sha256Hex(canonicalJson({ documentId: "doc_demo_pending", title: "Carta pendiente de firma", content: "Carta institucional pendiente de firma criptografica por ADMIN." })),
        createdByUserId: staff.id,
      },
      {
        id: signedDocId,
        title: signedDocTitle,
        content: signedDocContent,
        status: signedDocStatus,
        contentHash: signedDocHash,
        signature: signedDocSignature?.signature ?? null,
        signatureAlgorithm: signedDocSignature?.algorithm ?? null,
        signingKeyId: signedDocSignature?.keyFingerprint ?? null,
        signedByUserId: signedDocSignature ? admin.id : null,
        signedAt: signedDocSignature ? new Date(signedDocSignature.signedAt) : null,
        createdByUserId: staff.id,
      },
      {
        id: "doc_demo_rejected",
        title: "Solicitud rechazada",
        content: "Documento demo rechazado por requerir correcciones de contenido.",
        status: "REJECTED",
        contentHash: sha256Hex(canonicalJson({ documentId: "doc_demo_rejected", title: "Solicitud rechazada", content: "Documento demo rechazado por requerir correcciones de contenido." })),
        rejectedByUserId: admin.id,
        rejectedAt: dateFromToday(-2),
        rejectionReason: "Requiere correcciones antes de firma.",
        createdByUserId: staff.id,
      },
      {
        id: "doc_demo_draft",
        title: "Borrador operativo",
        content: "Borrador interno aun no enviado a firma.",
        status: "DRAFT",
        contentHash: sha256Hex(canonicalJson({ documentId: "doc_demo_draft", title: "Borrador operativo", content: "Borrador interno aun no enviado a firma." })),
        createdByUserId: admin.id,
      },
    ],
  });

  const demoFileId = "file_demo_text";
  const generalFolder = await prisma.secureFolder.create({
    data: {
      id: "folder_general",
      name: "General",
      description: "Carpeta default para expedientes cifrados.",
      createdByUserId: admin.id,
    },
  });
  const familyFolder = await prisma.secureFolder.create({
    data: {
      id: "folder_demo_familias",
      name: "Familias",
      description: "Expedientes demo de acompanamiento familiar.",
      createdByUserId: admin.id,
    },
  });
  const plainFile = Buffer.from("Expediente demo de Pasitos.\nEste contenido se guarda cifrado y solo ADMIN/STAFF puede recuperarlo.\n", "utf8");
  const encrypted = encryptBuffer(plainFile);
  const fileStorageKey = `files/${demoFileId}.enc`;
  const filePath = path.join(storageRoot(), fileStorageKey);
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, encrypted.encrypted);
  await prisma.secureFile.create({
    data: {
      id: demoFileId,
      folderId: generalFolder.id,
      subjectName: "Expediente demo",
      description: "Archivo de texto para probar preview y descarga autorizada.",
      originalName: "expediente-demo.txt",
      mimeType: "text/plain",
      byteSize: plainFile.length,
      storageKey: fileStorageKey,
      ivBase64: encrypted.ivBase64,
      authTagBase64: encrypted.authTagBase64,
      contentHash: sha256Hex(plainFile),
      createdByUserId: staff.id,
    },
  });
  const familyFileId = "file_demo_family_note";
  const familyPlainFile = Buffer.from("Nota familiar demo para probar carpetas y metadatos.\n", "utf8");
  const familyEncrypted = encryptBuffer(familyPlainFile);
  const familyStorageKey = `files/${familyFileId}.enc`;
  const familyPath = path.join(storageRoot(), familyStorageKey);
  await mkdir(path.dirname(familyPath), { recursive: true });
  await writeFile(familyPath, familyEncrypted.encrypted);
  await prisma.secureFile.create({
    data: {
      id: familyFileId,
      folderId: familyFolder.id,
      subjectName: "Familia Demo",
      description: "Archivo demo dentro de una carpeta no default.",
      originalName: "nota-familiar-demo.txt",
      mimeType: "text/plain",
      byteSize: familyPlainFile.length,
      storageKey: familyStorageKey,
      ivBase64: familyEncrypted.ivBase64,
      authTagBase64: familyEncrypted.authTagBase64,
      contentHash: sha256Hex(familyPlainFile),
      createdByUserId: admin.id,
    },
  });

  await prisma.auditLog.createMany({
    data: [
      {
        id: randomId("audit"),
        userId: admin.id,
        userName: admin.name,
        userRole: admin.role,
        action: "CREATE_USER",
        resourceType: "user",
        resourceId: admin2.id,
        status: "SUCCESS",
        detail: "Demo user creation audited for admin2@pasitos.local",
      },
      {
        id: randomId("audit"),
        userId: admin.id,
        userName: admin.name,
        userRole: admin.role,
        action: "CREATE_USER",
        resourceType: "user",
        resourceId: staff2.id,
        status: "SUCCESS",
        detail: "Demo user creation audited for staff2@pasitos.local",
      },
      {
        id: randomId("audit"),
        userId: admin.id,
        userName: admin.name,
        userRole: admin.role,
        action: "AUTH_LOGIN",
        resourceType: "auth",
        status: "SUCCESS",
        detail: "Demo login event",
      },
      {
        id: randomId("audit"),
        userId: staff.id,
        userName: staff.name,
        userRole: staff.role,
        action: "AUTH_LOGIN",
        resourceType: "auth",
        status: "SUCCESS",
        detail: "Demo login event",
      },
      {
        id: randomId("audit"),
        userId: staff.id,
        userName: staff.name,
        userRole: staff.role,
        action: "CERTIFICATE_BATCH_ISSUE",
        resourceType: "certificate",
        status: "SUCCESS",
        detail: "Demo batch issuance",
      },
      {
        id: randomId("audit"),
        userId: admin2.id,
        userName: admin2.name,
        userRole: admin2.role,
        action: "CERTIFICATE_SIGN",
        resourceType: "certificate",
        resourceId: "cert_demo_vencido_carlos",
        status: "SUCCESS",
        detail: "Demo certificate signed by second admin",
      },
      {
        id: randomId("audit"),
        userId: lector.id,
        userName: lector.name,
        userRole: lector.role,
        action: "PERMISSION_DENIED",
        resourceType: "document",
        status: "DENIED",
        detail: "LECTOR attempted document signing in demo data",
      },
      {
        id: randomId("audit"),
        userId: staff.id,
        userName: staff.name,
        userRole: staff.role,
        action: "SECURE_FILE_UPLOAD",
        resourceType: "secure_file",
        resourceId: demoFileId,
        status: "SUCCESS",
        detail: "Demo encrypted file upload",
      },
      {
        id: randomId("audit"),
        userId: admin.id,
        userName: admin.name,
        userRole: admin.role,
        action: "SECURE_FILE_PREVIEW",
        resourceType: "secure_file",
        resourceId: demoFileId,
        status: "SUCCESS",
        detail: "Demo encrypted file preview",
      },
      {
        id: randomId("audit"),
        userId: admin.id,
        userName: admin.name,
        userRole: admin.role,
        action: "CREATE_FOLDER",
        resourceType: "secure_folder",
        resourceId: familyFolder.id,
        status: "SUCCESS",
        detail: "Demo folder creation",
      },
      {
        id: randomId("audit"),
        userId: admin.id,
        userName: admin.name,
        userRole: admin.role,
        action: "REJECT_CERTIFICATE",
        resourceType: "certificate",
        resourceId: "cert_demo_rechazado_pedro",
        status: "SUCCESS",
        detail: "Demo certificate rejection",
      },
      {
        id: randomId("audit"),
        userId: admin.id,
        userName: admin.name,
        userRole: admin.role,
        action: "REVOKE_CERTIFICATE",
        resourceType: "certificate",
        resourceId: "cert_demo_revocado_jorge",
        status: "SUCCESS",
        detail: "Demo certificate revocation",
      },
    ],
  });

  console.log("Seed completed.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
