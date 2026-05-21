import { PrismaClient } from "@prisma/client";
import { createCipheriv, randomBytes, scryptSync, createHash } from "crypto";
import { mkdir, writeFile } from "fs/promises";
import path from "path";

const prisma = new PrismaClient();
const PASSWORD = "Pasitos2026!";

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

function certificateContent(certificateId, studentName, course, issueDate, expiresAt) {
  return {
    certificateId,
    studentName,
    course,
    issueDate: issueDate.toISOString(),
    expiresAt: expiresAt ? expiresAt.toISOString() : null,
  };
}

function documentPayload(documentId, title, content, contentHash) {
  return { documentId, title, contentHash, content };
}

async function signPayload(payload) {
  const serviceUrl = (process.env.SIGNING_SERVICE_URL ?? "http://127.0.0.1:8001").replace(/\/$/, "");
  const token = process.env.SIGNING_SERVICE_TOKEN ?? "dev-internal-token";
  const canonical = canonicalJson(payload);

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
  } catch {
    // The signing service can be started after seeding in local demos.
  }

  return {
    payload: canonical,
    signature: `-----BEGIN PGP SIGNATURE-----\nDEMO-SIGNATURE-${sha256Hex(canonical).slice(0, 32)}\n-----END PGP SIGNATURE-----`,
    algorithm: "GPG detached signature / SHA256 (demo fallback)",
    keyFingerprint: "DEMO-FINGERPRINT",
    signedAt: new Date().toISOString(),
  };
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

async function createCertificate({ id, studentName, course, issueDate, expiresAt, actorId, signerId }) {
  const content = certificateContent(id, studentName, course, issueDate, expiresAt);
  const contentHash = sha256Hex(canonicalJson(content));
  const signed = await signPayload({ ...content, contentHash });
  return prisma.certificate.create({
    data: {
      id,
      studentName,
      course,
      issueDate,
      expiresAt,
      contentHash,
      signature: signed.signature,
      signatureAlgorithm: signed.algorithm,
      signingKeyId: signed.keyFingerprint,
      signedByUserId: signerId,
      signedAt: new Date(signed.signedAt),
      issuedByUserId: actorId,
      pdfStorageKey: `certificates/pasitos-certificado-${id}.pdf`,
      qrCodeUrl: `${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"}/verify/${id}`,
    },
  });
}

async function main() {
  await prisma.auditLog.deleteMany();
  await prisma.secureFile.deleteMany();
  await prisma.document.deleteMany();
  await prisma.certificate.deleteMany();
  await prisma.user.deleteMany();

  const admin = await prisma.user.create({
    data: {
      id: "user_admin",
      name: "Admin Pasitos",
      email: "admin@pasitos.local",
      passwordHash: hashPassword(PASSWORD),
      role: "ADMIN",
    },
  });
  const staff = await prisma.user.create({
    data: {
      id: "user_staff",
      name: "Staff Pasitos",
      email: "staff@pasitos.local",
      passwordHash: hashPassword(PASSWORD),
      role: "STAFF",
    },
  });
  const lector = await prisma.user.create({
    data: {
      id: "user_lector",
      name: "Lector Pasitos",
      email: "lector@pasitos.local",
      passwordHash: hashPassword(PASSWORD),
      role: "LECTOR",
    },
  });

  await createCertificate({
    id: "cert_demo_vigente_ana",
    studentName: "Ana Lopez",
    course: "Lectoescritura inicial",
    issueDate: dateFromToday(-30),
    expiresAt: dateFromToday(335),
    actorId: staff.id,
    signerId: admin.id,
  });
  await createCertificate({
    id: "cert_demo_vencido_carlos",
    studentName: "Carlos Ramirez",
    course: "Apoyo escolar comunitario",
    issueDate: dateFromToday(-450),
    expiresAt: dateFromToday(-80),
    actorId: staff.id,
    signerId: admin.id,
  });
  await createCertificate({
    id: "cert_demo_sin_vencimiento_maria",
    studentName: "Maria Torres",
    course: "Taller de salud preventiva",
    issueDate: dateFromToday(-10),
    expiresAt: null,
    actorId: admin.id,
    signerId: admin.id,
  });

  const signedDocId = "doc_demo_signed";
  const signedDocTitle = "Constancia de colaboracion";
  const signedDocContent = "Documento institucional demo para acreditar una colaboracion comunitaria.";
  const signedDocHash = sha256Hex(canonicalJson({ documentId: signedDocId, title: signedDocTitle, content: signedDocContent }));
  const signedDocSignature = await signPayload(documentPayload(signedDocId, signedDocTitle, signedDocContent, signedDocHash));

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
        status: "SIGNED",
        contentHash: signedDocHash,
        signature: signedDocSignature.signature,
        signatureAlgorithm: signedDocSignature.algorithm,
        signingKeyId: signedDocSignature.keyFingerprint,
        signedByUserId: admin.id,
        signedAt: new Date(signedDocSignature.signedAt),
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
  const plainFile = Buffer.from("Expediente demo de Pasitos.\nEste contenido se guarda cifrado y solo ADMIN/STAFF puede recuperarlo.\n", "utf8");
  const encrypted = encryptBuffer(plainFile);
  const fileStorageKey = `files/${demoFileId}.enc`;
  const filePath = path.join(storageRoot(), fileStorageKey);
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, encrypted.encrypted);
  await prisma.secureFile.create({
    data: {
      id: demoFileId,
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

  await prisma.auditLog.createMany({
    data: [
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
        action: "CERTIFICATE_BATCH_ISSUE",
        resourceType: "certificate",
        status: "SUCCESS",
        detail: "Demo batch issuance",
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
