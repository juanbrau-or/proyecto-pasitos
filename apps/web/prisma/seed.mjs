import { createHash, randomBytes, scryptSync } from "node:crypto";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const issueDate = new Date("2026-05-17T05:25:21.836Z");

function hashPassword(password) {
  const salt = randomBytes(16).toString("base64url");
  const hash = scryptSync(password, salt, 64).toString("base64url");
  return `${salt}.${hash}`;
}

function sha256Hex(value) {
  return createHash("sha256").update(value).digest("hex");
}

const users = [
  {
    id: "usr_admin",
    name: "Admin Pasitos",
    email: "admin@pasitos.local",
    role: "ADMIN",
    password: "pasitos-admin",
  },
  {
    id: "usr_staff",
    name: "Staff Administrativo",
    email: "staff@pasitos.local",
    role: "STAFF",
    password: "pasitos-staff",
  },
  {
    id: "usr_director",
    name: "Directora Pasitos",
    email: "directora@pasitos.local",
    role: "DIRECTOR",
    password: "pasitos-director",
  },
];

const certificates = [
  ["cert_demo_pasitos", "Sofia Hernandez", "Taller de Estimulacion Temprana", "usr_staff"],
  ["cert_demo_lectoescritura", "Diego Ramirez", "Programa de Lectoescritura Inicial", "usr_staff"],
  ["cert_demo_familias", "Valentina Lopez", "Acompanamiento Familiar y Crianza Positiva", "usr_admin"],
  ["cert_demo_motricidad", "Nicolas Perez", "Taller de Motricidad y Juego", "usr_staff"],
];

const documents = [
  {
    id: "doc_convenio_001",
    title: "Convenio de colaboracion comunitaria",
    documentType: "AGREEMENT",
    content:
      "Convenio institucional entre Pasitos y aliados comunitarios para coordinar actividades de atencion, formacion y seguimiento.",
  },
  {
    id: "doc_carta_001",
    title: "Carta institucional de acreditacion",
    documentType: "LETTER",
    content:
      "Carta oficial que acredita la participacion de Pasitos en programas de apoyo a beneficiarios y familias.",
  },
  {
    id: "doc_convenio_002",
    title: "Convenio de resguardo de datos sensibles",
    documentType: "AGREEMENT",
    content:
      "Acuerdo interno para regular el acceso a expedientes de beneficiarios, bitacoras de auditoria y protocolos de confidencialidad.",
  },
  {
    id: "doc_carta_002",
    title: "Carta de autorizacion para talleres externos",
    documentType: "LETTER",
    content:
      "Carta institucional para autorizar actividades formativas fuera de sede con acompanamiento administrativo y supervision directiva.",
  },
];

async function main() {
  for (const user of users) {
    await prisma.user.upsert({
      where: { id: user.id },
      update: {
        name: user.name,
        email: user.email,
        role: user.role,
        active: true,
        emailVerified: new Date(),
      },
      create: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        passwordHash: hashPassword(user.password),
        active: true,
        emailVerified: new Date(),
        createdAt: issueDate,
      },
    });
  }

  for (const [id, studentName, course, issuedByUserId] of certificates) {
    await prisma.certificate.upsert({
      where: { id },
      update: { studentName, course, issuedByUserId },
      create: {
        id,
        studentName,
        course,
        issueDate,
        issuedByUserId,
        qrCodeUrl: `http://localhost:3000/verify/${id}`,
        pdfStorageKey: null,
      },
    });
  }

  for (const document of documents) {
    await prisma.document.upsert({
      where: { id: document.id },
      update: {
        title: document.title,
        documentType: document.documentType,
        content: document.content,
        contentHash: sha256Hex(document.content),
      },
      create: {
        ...document,
        status: "PENDING",
        contentHash: sha256Hex(document.content),
        createdAt: issueDate,
      },
    });
  }

  await prisma.auditLog.upsert({
    where: { id: "audit_seed_cert_001" },
    update: {},
    create: {
      id: "audit_seed_cert_001",
      timestamp: issueDate,
      userId: "usr_staff",
      userRole: "STAFF",
      action: "WRITE",
      resourceId: "cert_demo_lectoescritura",
      status: "SUCCESS",
    },
  });
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
