import { PrismaClient } from "@prisma/client";
import { createCipheriv, randomBytes, scryptSync, createHash } from "crypto";
import { mkdir, writeFile } from "fs/promises";
import path from "path";

const prisma = new PrismaClient();

function randomId(prefix) {
  return `${prefix}_${randomBytes(8).toString("hex")}`;
}

const certificateIdAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function certificateIdCandidate() {
  return Array.from(randomBytes(16), (byte) => certificateIdAlphabet[byte & 31]).join("");
}

async function generateCertificateId() {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const id = certificateIdCandidate();
    const existing = await prisma.certificate.findUnique({ where: { id }, select: { id: true } });
    if (!existing) return id;
  }
  throw new Error("No fue posible generar un folio único de certificado.");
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

function canonicalJson(value) {
  return JSON.stringify(sortObject(value));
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

function fixedDate(text) {
  return new Date(`${text}T00:00:00.000Z`);
}

function fullName(firstName, lastName) {
  return `${firstName.trim()} ${lastName.trim()}`.trim();
}

function certificateContent(input) {
  return {
    version: "certificate-content-v2",
    certificateId: input.id,
    studentName: fullName(input.firstName, input.lastName),
    firstName: input.firstName.trim(),
    lastName: input.lastName.trim(),
    birthDate: input.birthDate.toISOString(),
    curp: input.curp.trim().toUpperCase(),
    email: input.email.trim().toLowerCase(),
    course: input.course.trim(),
    courseStartDate: input.courseStartDate.toISOString(),
    courseEndDate: input.courseEndDate.toISOString(),
    grade: normalizeCanonicalGrade(input.grade),
    result: input.result,
    observations: input.observations?.trim() || null,
    issueDate: input.issueDate.toISOString(),
    expiresAt: input.expiresAt ? input.expiresAt.toISOString() : null,
    createdByUserId: input.actorId,
  };
}

function certificateCanonicalPayload(input) {
  return canonicalJson({
    ...certificateContent(input),
    version: "certificate-v2",
    signedByUserId: input.signerId,
    signedAt: input.signedAt.toISOString(),
  });
}

function signingServiceConfig() {
  return {
    serviceUrl: (process.env.SIGNING_SERVICE_URL ?? "http://127.0.0.1:8001").replace(/\/$/, ""),
    token: process.env.SIGNING_SERVICE_TOKEN ?? "dev-internal-token",
  };
}

async function signPayload(payload) {
  if (signPayload.unavailable) return null;
  const { serviceUrl, token } = signingServiceConfig();
  try {
    const response = await fetch(`${serviceUrl}/sign`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-signing-token": token,
      },
      body: JSON.stringify({ payload }),
      signal: AbortSignal.timeout(5000),
    });
    if (response.ok) return response.json();
    console.warn(`Signing service returned HTTP ${response.status}; demo certificate will remain pending.`);
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown error";
    console.warn(`Signing service unavailable (${message}); demo certificate will remain pending.`);
    signPayload.unavailable = true;
  }
  return null;
}
signPayload.unavailable = false;

async function verifyPayloadSignature(payload, signature) {
  const { serviceUrl, token } = signingServiceConfig();
  const response = await fetch(`${serviceUrl}/verify-signature`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-signing-token": token,
    },
    body: JSON.stringify({ payload, signature }),
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`Signature verification failed with HTTP ${response.status}`);
  return response.json();
}

async function signCertificatePayload(canonicalPayload) {
  const signed = await signPayload(canonicalPayload);
  if (!signed) return null;
  if (signed.payload !== canonicalPayload) {
    console.warn("Signing service returned a different payload; demo certificate will remain pending.");
    return null;
  }
  try {
    const verification = await verifyPayloadSignature(canonicalPayload, signed.signature);
    if (!verification.valid) {
      console.warn(`Generated demo signature did not verify (${verification.status}); demo certificate will remain pending.`);
      return null;
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown verification error";
    console.warn(`Could not verify generated demo signature (${message}); demo certificate will remain pending.`);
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

async function createCertificate(input) {
  const id = input.id ?? await generateCertificateId();
  const grade = normalizeGrade(input.grade);
  const expiresAt = Object.hasOwn(input, "expiresAt") ? input.expiresAt : input.courseEndDate;
  const content = certificateContent({ ...input, id, grade, expiresAt });
  const contentHash = sha256Hex(canonicalJson(content));
  const shouldSign = input.signed !== false && !input.rejected;
  const signedAt = shouldSign ? new Date() : null;
  const canonicalPayload = signedAt ? certificateCanonicalPayload({ ...input, id, grade, expiresAt, signedAt }) : null;
  const canonicalPayloadHash = canonicalPayload ? sha256Hex(canonicalPayload) : null;
  const signedPayload = canonicalPayload ? await signCertificatePayload(canonicalPayload) : null;
  const hasSignature = Boolean(signedPayload);
  const status = input.rejected ? "REJECTED" : input.revoked && hasSignature ? "REVOKED" : hasSignature ? "SIGNED" : "PENDING_SIGNATURE";

  return prisma.certificate.create({
    data: {
      id,
      studentName: fullName(input.firstName, input.lastName),
      firstName: input.firstName,
      lastName: input.lastName,
      birthDate: input.birthDate,
      curp: input.curp.toUpperCase(),
      email: input.email.toLowerCase(),
      course: input.course,
      courseStartDate: input.courseStartDate,
      courseEndDate: input.courseEndDate,
      grade,
      result: input.result,
      observations: input.observations ?? null,
      issueDate: input.issueDate,
      expiresAt,
      contentHash: canonicalPayloadHash ?? contentHash,
      canonicalPayload: hasSignature ? canonicalPayload : null,
      canonicalPayloadHash: hasSignature ? canonicalPayloadHash : null,
      signature: signedPayload?.signature ?? null,
      signatureAlgorithm: signedPayload ? "GPG" : null,
      signingKeyId: signedPayload?.keyFingerprint ?? null,
      signedByUserId: hasSignature ? input.signerId : null,
      signedAt: hasSignature ? signedAt : null,
      issuedByUserId: input.actorId,
      createdByUserId: input.actorId,
      status,
      pdfStorageKey: `certificates/pasitos-certificado-${id}.pdf`,
      qrCodeUrl: `${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"}/verify/${id}`,
      revokedAt: status === "REVOKED" ? dateFromToday(-1) : null,
      revokedByUserId: status === "REVOKED" ? input.signerId : null,
      revocationReason: status === "REVOKED" ? "Revocado en datos demo para probar el flujo publico." : null,
      rejectedAt: input.rejected ? dateFromToday(-1) : null,
      rejectedByUserId: input.rejected ? input.signerId : null,
      rejectionReason: input.rejected ? "Rechazado en datos demo para probar el flujo publico." : null,
      createdAt: input.createdAt ?? input.issueDate,
    },
  });
}

async function createEncryptedFile({ id, folderId, subjectName, description, originalName, text, mimeType, createdByUserId }) {
  const plainFile = Buffer.from(text, "utf8");
  const encrypted = encryptBuffer(plainFile);
  const storageKey = `files/${id}.enc`;
  const filePath = path.join(storageRoot(), storageKey);
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, encrypted.encrypted);
  return prisma.secureFile.create({
    data: {
      id,
      folderId,
      subjectName,
      description,
      originalName,
      mimeType,
      byteSize: plainFile.length,
      storageKey,
      ivBase64: encrypted.ivBase64,
      authTagBase64: encrypted.authTagBase64,
      contentHash: sha256Hex(plainFile),
      createdByUserId,
    },
  });
}

async function main() {
  await prisma.auditLog.deleteMany();
  await prisma.secureFile.deleteMany();
  await prisma.secureFolder.updateMany({ data: { parentId: null } });
  await prisma.secureFolder.deleteMany();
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

  const certificateBase = {
    courseStartDate: dateFromToday(-45),
    courseEndDate: dateFromToday(320),
    issueDate: dateFromToday(-20),
    result: "ACREDITADO",
  };

  const certAna = await createCertificate({
    firstName: "Ana Maria",
    lastName: "Lopez Hernandez",
    birthDate: fixedDate("2001-05-18"),
    curp: "LOHA010518MJCPRNA4",
    email: "ana.lopez@example.com",
    course: "Puericultura",
    grade: 95,
    actorId: staff.id,
    signerId: admin.id,
    observations: "Solicito constancia digital para expediente interno.",
    ...certificateBase,
  });
  const certCarlos = await createCertificate({
    firstName: "Carlos",
    lastName: "Ramirez Cruz",
    birthDate: fixedDate("1990-01-01"),
    curp: "RACC900101HJCMRL09",
    email: "carlos.ramirez@example.com",
    course: "Apoyo escolar comunitario",
    grade: 88,
    courseStartDate: dateFromToday(-500),
    courseEndDate: dateFromToday(-80),
    issueDate: dateFromToday(-460),
    result: "ACREDITADO",
    actorId: staff2.id,
    signerId: admin2.id,
    observations: "Certificado vencido conservado para prueba de verificacion.",
  });
  await createCertificate({
    firstName: "Maria",
    lastName: "Torres Morales",
    birthDate: fixedDate("1995-02-10"),
    curp: "TOMM950210MJCRRR05",
    email: "maria.torres@example.com",
    course: "Taller de salud preventiva",
    grade: 100,
    courseStartDate: dateFromToday(-18),
    courseEndDate: dateFromToday(120),
    issueDate: dateFromToday(-10),
    expiresAt: null,
    result: "ACREDITADO",
    actorId: admin3.id,
    signerId: admin3.id,
    observations: "Sin vencimiento administrativo.",
  });
  await createCertificate({
    firstName: "Lucia",
    lastName: "Herrera Diaz",
    birthDate: fixedDate("2002-07-22"),
    curp: "HEDL020722MJCRZC02",
    email: "lucia.herrera@example.com",
    course: "Acompanamiento familiar",
    grade: 91.5,
    courseStartDate: dateFromToday(-7),
    courseEndDate: dateFromToday(180),
    issueDate: dateFromToday(-3),
    result: "PENDIENTE",
    actorId: staff2.id,
    signerId: admin.id,
    signed: false,
    observations: "Pendiente de revision por ADMIN.",
  });
  const certJorge = await createCertificate({
    firstName: "Jorge",
    lastName: "Medina Salas",
    birthDate: fixedDate("1988-03-09"),
    curp: "MESJ880309HJCDLR08",
    email: "jorge.medina@example.com",
    course: "Primeros auxilios comunitarios",
    grade: 93.25,
    courseStartDate: dateFromToday(-80),
    courseEndDate: dateFromToday(120),
    issueDate: dateFromToday(-60),
    result: "ACREDITADO",
    actorId: staff3.id,
    signerId: admin2.id,
    revoked: true,
    observations: "Revocado en demo para validar estado publico.",
  });
  const certPedro = await createCertificate({
    firstName: "Pedro",
    lastName: "Santos Reyes",
    birthDate: fixedDate("1999-11-12"),
    curp: "SARP991112HJCNYS03",
    email: "pedro.santos@example.com",
    course: "Acompanamiento familiar",
    grade: 72,
    courseStartDate: dateFromToday(-10),
    courseEndDate: dateFromToday(180),
    issueDate: dateFromToday(-5),
    result: "NO_ACREDITADO",
    actorId: staff3.id,
    signerId: admin3.id,
    signed: false,
    rejected: true,
    observations: "Rechazado en demo para validar flujo interno.",
  });

  const extraCertificateInputs = [
    ["Sofia", "Martinez Flores", "Puericultura", 98, "ACREDITADO", -2, staff.id, admin.id],
    ["María Fernanda Alejandra de los Ángeles", "Hernández Rodríguez", "Programa Integral de Capacitación Especializada en Puericultura y Cuidado Infantil Comunitario", 96.5, "ACREDITADO", -6, staff.id, admin2.id],
    ["Valeria", "Nava Ortiz", "Primeros auxilios comunitarios", 89, "ACREDITADO", -14, staff2.id, admin.id],
    ["Daniel", "Cortes Mejia", "Cuidado infantil comunitario", 83, "ACREDITADO", -21, staff3.id, admin3.id],
    ["Renata", "Silva Ponce", "Acompañamiento familiar", 78, "NO_ACREDITADO", -28, staff.id, admin.id],
    ["Mateo", "Garcia Luna", "Taller de salud preventiva", 92, "ACREDITADO", -42, staff2.id, admin2.id],
    ["Andrea", "Mendoza Ruiz", "Puericultura", 87, "ACREDITADO", -58, staff3.id, admin.id],
    ["Diego", "Aguilar Soto", "Primeros auxilios comunitarios", 75, "NO_ACREDITADO", -73, staff.id, admin3.id],
    ["Camila", "Vega Mora", "Cuidado infantil comunitario", 94, "ACREDITADO", -95, staff2.id, admin.id],
    ["Luis", "Rivera Castro", "Acompañamiento familiar", 81, "ACREDITADO", -120, staff3.id, admin2.id],
    ["Isabella", "Campos Diaz", "Puericultura", 99, "ACREDITADO", -150, staff.id, admin.id],
    ["Emiliano", "Reyes Salas", "Taller de salud preventiva", 68, "NO_ACREDITADO", -185, staff2.id, admin3.id],
    ["Regina", "Moreno Arias", "Primeros auxilios comunitarios", 90, "ACREDITADO", -220, staff3.id, admin.id],
    ["Joaquin", "Ortega Prieto", "Cuidado infantil comunitario", 84, "ACREDITADO", -260, staff.id, admin2.id],
    ["Ximena", "Rojas Beltran", "Acompañamiento familiar", 91, "PENDIENTE", -300, staff2.id, admin.id, false],
    ["Sebastian", "Fuentes Leon", "Puericultura", 86, "ACREDITADO", -335, staff3.id, admin3.id],
    ["Paula", "Navarro Cruz", "Primeros auxilios comunitarios", 97, "ACREDITADO", -370, staff.id, admin.id],
    ["Gael", "Serrano Ibarra", "Cuidado infantil comunitario", 74, "NO_ACREDITADO", -410, staff2.id, admin2.id],
    ["Abril", "Palacios Vega", "Taller de salud preventiva", 88, "ACREDITADO", -455, staff3.id, admin.id],
    ["Nicolas", "Paredes Solis", "Acompañamiento familiar", 93, "ACREDITADO", -520, staff.id, admin3.id],
    ["Elena", "Carrillo Montes", "Puericultura", 82, "PENDIENTE", -9, staff2.id, admin.id, false],
    ["Hector", "Bautista Rios", "Primeros auxilios comunitarios", 79, "PENDIENTE", -33, staff3.id, admin2.id, false],
    ["Jimena", "Valdes Perez", "Cuidado infantil comunitario", 95, "ACREDITADO", -66, staff.id, admin.id],
    ["Omar", "Escobar Nieto", "Taller de salud preventiva", 70, "NO_ACREDITADO", -390, staff2.id, admin2.id],
  ];

  const extraCertificates = [];
  for (const [index, entry] of extraCertificateInputs.entries()) {
    const [firstName, lastName, course, grade, result, dayOffset, actorId, signerId, signed = true] = entry;
    const courseStartOffset = Number(dayOffset) - 25;
    const courseEndOffset = Number(dayOffset) + 95;
    extraCertificates.push(
      await createCertificate({
        firstName,
        lastName,
        birthDate: fixedDate(`199${index % 10}-0${(index % 8) + 1}-1${index % 9}`),
        curp: `DEMO${String(index).padStart(6, "0")}MJCMXA${String(index).padStart(2, "0").slice(-2)}`,
        email: `demo.cert.${index + 1}@example.com`,
        course,
        grade,
        courseStartDate: dateFromToday(courseStartOffset),
        courseEndDate: dateFromToday(courseEndOffset),
        issueDate: dateFromToday(Number(dayOffset)),
        result,
        actorId,
        signerId,
        signed,
      }),
    );
  }

  const rootFolder = await prisma.secureFolder.create({
    data: {
      id: "folder_general",
      name: "Inicio",
      description: "Carpeta raíz para expedientes cifrados.",
      createdByUserId: admin.id,
    },
  });
  const beneficiaries = await prisma.secureFolder.create({
    data: {
      id: "folder_beneficiarios",
      name: "Beneficiarios",
      description: "Expedientes por beneficiario.",
      parentId: rootFolder.id,
      createdByUserId: admin.id,
    },
  });
  const yearFolder = await prisma.secureFolder.create({
    data: {
      id: "folder_beneficiarios_2026",
      name: "2026",
      parentId: beneficiaries.id,
      createdByUserId: admin.id,
    },
  });
  const courseFolder = await prisma.secureFolder.create({
    data: {
      id: "folder_puericultura",
      name: "Curso puericultura",
      parentId: yearFolder.id,
      createdByUserId: admin.id,
    },
  });
  const personalDocs = await prisma.secureFolder.create({
    data: {
      id: "folder_documentos_personales",
      name: "Documentos personales",
      parentId: courseFolder.id,
      createdByUserId: staff.id,
    },
  });
  const evaluations = await prisma.secureFolder.create({
    data: {
      id: "folder_evaluaciones",
      name: "Evaluaciones",
      parentId: courseFolder.id,
      createdByUserId: staff.id,
    },
  });
  const receipts = await prisma.secureFolder.create({
    data: {
      id: "folder_comprobantes",
      name: "Comprobantes",
      parentId: courseFolder.id,
      createdByUserId: staff2.id,
    },
  });
  const followUp = await prisma.secureFolder.create({
    data: {
      id: "folder_seguimiento",
      name: "Seguimiento familiar",
      parentId: beneficiaries.id,
      createdByUserId: admin2.id,
    },
  });

  await createEncryptedFile({
    id: "file_demo_text",
    folderId: personalDocs.id,
    subjectName: "Ana Maria Lopez Hernandez",
    description: "Archivo de texto para probar preview y descarga autorizada.",
    originalName: "identificacion-demo.txt",
    mimeType: "text/plain",
    text: "Expediente demo de Pasitos.\nEste contenido se guarda cifrado y solo ADMIN/STAFF puede recuperarlo.\n",
    createdByUserId: staff.id,
  });
  await createEncryptedFile({
    id: "file_demo_family_note",
    folderId: evaluations.id,
    subjectName: "Ana Maria Lopez Hernandez",
    description: "Evaluación final demo.",
    originalName: "evaluacion-final-demo.txt",
    mimeType: "text/plain",
    text: "Evaluación final demo para probar carpetas anidadas y metadatos.\n",
    createdByUserId: admin.id,
  });
  const extraFiles = [
    [personalDocs.id, "Carlos Ramirez Cruz", "Comprobante de identidad.", "identificacion-carlos.txt", "text/plain", "Identificación demo de Carlos.\n"],
    [personalDocs.id, "Maria Torres Morales", "Formato de inscripción.", "inscripcion-maria.txt", "text/plain", "Inscripción demo con datos mínimos.\n"],
    [evaluations.id, "Sofia Martinez Flores", "Evaluación de puericultura.", "evaluacion-sofia.txt", "text/plain", "Resultado destacado en actividades prácticas.\n"],
    [evaluations.id, "Daniel Cortes Mejia", "Registro de asistencia.", "asistencia-daniel.txt", "text/plain", "Asistencia completa al programa.\n"],
    [receipts.id, "Valeria Nava Ortiz", "Comprobante de pago demo.", "comprobante-valeria.txt", "text/plain", "Comprobante demo sin valor fiscal.\n"],
    [receipts.id, "Mateo Garcia Luna", "Comprobante administrativo.", "comprobante-mateo.txt", "text/plain", "Comprobante demo para explorador de archivos.\n"],
    [followUp.id, "Renata Silva Ponce", "Nota de seguimiento.", "seguimiento-renata.txt", "text/plain", "Nota de seguimiento familiar demo.\n"],
    [followUp.id, "Luis Rivera Castro", "Entrevista inicial.", "entrevista-luis.txt", "text/plain", "Entrevista inicial de acompañamiento.\n"],
  ];
  for (const [index, entry] of extraFiles.entries()) {
    const [folderId, subjectName, description, originalName, mimeType, text] = entry;
    await createEncryptedFile({
      id: `file_demo_extra_${index + 1}`,
      folderId,
      subjectName,
      description,
      originalName,
      mimeType,
      text,
      createdByUserId: index % 2 === 0 ? staff.id : admin.id,
    });
  }

  await prisma.auditLog.createMany({
    data: [
      {
        id: randomId("audit"),
        timestamp: dateFromToday(-340),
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
        timestamp: dateFromToday(-190),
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
        timestamp: dateFromToday(-120),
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
        timestamp: dateFromToday(-95),
        userId: admin2.id,
        userName: admin2.name,
        userRole: admin2.role,
        action: "CERTIFICATE_SIGN",
        resourceType: "certificate",
        resourceId: certCarlos.id,
        status: "SUCCESS",
        detail: "Demo certificate signed by second admin",
      },
      {
        id: randomId("audit"),
        timestamp: dateFromToday(-45),
        userId: lector.id,
        userName: lector.name,
        userRole: lector.role,
        action: "PERMISSION_DENIED",
        resourceType: "secure_file",
        status: "DENIED",
        detail: "LECTOR attempted secure file download in demo data",
      },
      {
        id: randomId("audit"),
        timestamp: dateFromToday(-24),
        userId: staff.id,
        userName: staff.name,
        userRole: staff.role,
        action: "SECURE_FILE_UPLOAD",
        resourceType: "secure_file",
        resourceId: "file_demo_text",
        status: "SUCCESS",
        detail: "Demo encrypted file upload",
      },
      {
        id: randomId("audit"),
        timestamp: dateFromToday(-18),
        userId: admin.id,
        userName: admin.name,
        userRole: admin.role,
        action: "CREATE_FOLDER",
        resourceType: "secure_folder",
        resourceId: courseFolder.id,
        status: "SUCCESS",
        detail: "Demo nested folder creation",
      },
      {
        id: randomId("audit"),
        timestamp: dateFromToday(-8),
        userId: admin.id,
        userName: admin.name,
        userRole: admin.role,
        action: "REJECT_CERTIFICATE",
        resourceType: "certificate",
        resourceId: certPedro.id,
        status: "SUCCESS",
        detail: "Demo certificate rejection",
      },
      {
        id: randomId("audit"),
        timestamp: dateFromToday(-4),
        userId: admin.id,
        userName: admin.name,
        userRole: admin.role,
        action: "REVOKE_CERTIFICATE",
        resourceType: "certificate",
        resourceId: certJorge.id,
        status: "SUCCESS",
        detail: "Demo certificate revocation",
      },
      {
        id: randomId("audit"),
        timestamp: dateFromToday(-1),
        userId: admin.id,
        userName: admin.name,
        userRole: admin.role,
        action: "SECURE_FILE_PREVIEW",
        resourceType: "secure_file",
        resourceId: "file_demo_text",
        status: "SUCCESS",
        detail: "Demo encrypted file preview",
      },
      {
        id: randomId("audit"),
        timestamp: dateFromToday(-70),
        userId: admin.id,
        userName: admin.name,
        userRole: admin.role,
        action: "UPDATE_USER_ROLE",
        resourceType: "user",
        resourceId: staff3.id,
        status: "SUCCESS",
        detail: "Demo role update event",
      },
      {
        id: randomId("audit"),
        timestamp: dateFromToday(-365),
        userId: admin3.id,
        userName: admin3.name,
        userRole: admin3.role,
        action: "CERTIFICATE_PDF_DOWNLOAD",
        resourceType: "certificate",
        resourceId: certAna.id,
        status: "SUCCESS",
        detail: "Demo PDF download event",
      },
      {
        id: randomId("audit"),
        timestamp: dateFromToday(-510),
        userId: staff2.id,
        userName: staff2.name,
        userRole: staff2.role,
        action: "CERTIFICATE_ISSUE",
        resourceType: "certificate",
        resourceId: extraCertificates[19]?.id ?? certAna.id,
        status: "SUCCESS",
        detail: "Demo old certificate issue event",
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
