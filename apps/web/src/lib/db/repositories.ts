import "server-only";

import { createCipheriv, randomBytes, scryptSync } from "crypto";
import { createJsonRepository } from "./json-store";
import { hashPassword } from "@/lib/crypto";
import type {
  AuditLogRecord,
  CertificateRecord,
  InstitutionalDocumentRecord,
  SecureFileRecord,
  UserRecord,
} from "@/types/domain";

const now = new Date().toISOString();

function seedUsers(): UserRecord[] {
  return [
    {
      id: "usr_admin",
      name: "Admin Pasitos",
      email: "admin@pasitos.local",
      role: "ADMIN",
      passwordHash: hashPassword("pasitos-admin"),
      active: true,
      createdAt: now,
    },
    {
      id: "usr_staff",
      name: "Staff Administrativo",
      email: "staff@pasitos.local",
      role: "STAFF",
      passwordHash: hashPassword("pasitos-staff"),
      active: true,
      createdAt: now,
    },
    {
      id: "usr_director",
      name: "Directora Pasitos",
      email: "directora@pasitos.local",
      role: "DIRECTOR",
      passwordHash: hashPassword("pasitos-director"),
      active: true,
      createdAt: now,
    },
  ];
}

function seedCertificates(): CertificateRecord[] {
  return [
    {
      id: "cert_demo_pasitos",
      studentName: "Sofia Hernandez",
      courseName: "Taller de Estimulacion Temprana",
      issuedAt: now,
      issuedByUserId: "usr_staff",
      verificationUrl: "http://localhost:3000/verify/cert_demo_pasitos",
      pdfBase64: "",
    },
    {
      id: "cert_demo_lectoescritura",
      studentName: "Diego Ramirez",
      courseName: "Programa de Lectoescritura Inicial",
      issuedAt: now,
      issuedByUserId: "usr_staff",
      verificationUrl: "http://localhost:3000/verify/cert_demo_lectoescritura",
      pdfBase64: "",
    },
    {
      id: "cert_demo_familias",
      studentName: "Valentina Lopez",
      courseName: "Acompanamiento Familiar y Crianza Positiva",
      issuedAt: now,
      issuedByUserId: "usr_admin",
      verificationUrl: "http://localhost:3000/verify/cert_demo_familias",
      pdfBase64: "",
    },
    {
      id: "cert_demo_motricidad",
      studentName: "Nicolas Perez",
      courseName: "Taller de Motricidad y Juego",
      issuedAt: now,
      issuedByUserId: "usr_staff",
      verificationUrl: "http://localhost:3000/verify/cert_demo_motricidad",
      pdfBase64: "",
    },
  ];
}

function seedDocuments(): InstitutionalDocumentRecord[] {
  return [
    {
      id: "doc_convenio_001",
      title: "Convenio de colaboracion comunitaria",
      documentType: "AGREEMENT",
      content:
        "Convenio institucional entre Pasitos y aliados comunitarios para coordinar actividades de atencion, formacion y seguimiento.",
      status: "PENDING_SIGNATURE",
      createdAt: now,
      signedAt: null,
      signedByUserId: null,
      signatureHash: null,
    },
    {
      id: "doc_carta_001",
      title: "Carta institucional de acreditacion",
      documentType: "LETTER",
      content:
        "Carta oficial que acredita la participacion de Pasitos en programas de apoyo a beneficiarios y familias.",
      status: "PENDING_SIGNATURE",
      createdAt: now,
      signedAt: null,
      signedByUserId: null,
      signatureHash: null,
    },
    {
      id: "doc_convenio_002",
      title: "Convenio de resguardo de datos sensibles",
      documentType: "AGREEMENT",
      content:
        "Acuerdo interno para regular el acceso a expedientes de beneficiarios, bitacoras de auditoria y protocolos de confidencialidad.",
      status: "PENDING_SIGNATURE",
      createdAt: now,
      signedAt: null,
      signedByUserId: null,
      signatureHash: null,
    },
    {
      id: "doc_carta_002",
      title: "Carta de autorizacion para talleres externos",
      documentType: "LETTER",
      content:
        "Carta institucional para autorizar actividades formativas fuera de sede con acompanamiento administrativo y supervision directiva.",
      status: "PENDING_SIGNATURE",
      createdAt: now,
      signedAt: null,
      signedByUserId: null,
      signatureHash: null,
    },
  ];
}

function encryptSeedFile(content: string): Pick<
  SecureFileRecord,
  "encryptedPayloadBase64" | "ivBase64" | "authTagBase64"
> {
  const secret = process.env.PASITOS_STORAGE_SECRET ?? "pasitos-dev-storage-secret-change-before-production";
  const key = scryptSync(secret, "pasitos-secure-files", 32);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(content, "utf8"), cipher.final()]);

  return {
    encryptedPayloadBase64: encrypted.toString("base64"),
    ivBase64: iv.toString("base64"),
    authTagBase64: cipher.getAuthTag().toString("base64"),
  };
}

function seedSecureFiles(): SecureFileRecord[] {
  return [
    {
      id: "file_mateo_historial",
      beneficiaryName: "Mateo Garcia",
      fileName: "historial-inicial.txt",
      mimeType: "text/plain",
      ...encryptSeedFile(
        "Evaluacion inicial: lenguaje receptivo en seguimiento. Contacto familiar autorizado para sesiones de martes.",
      ),
      createdAt: now,
      createdByUserId: "usr_staff",
      updatedAt: now,
    },
    {
      id: "file_lucia_identidad",
      beneficiaryName: "Lucia Torres",
      fileName: "identificacion-responsable.txt",
      mimeType: "text/plain",
      ...encryptSeedFile(
        "Documento de identidad del responsable validado. CURP y domicilio resguardados para tramite interno.",
      ),
      createdAt: now,
      createdByUserId: "usr_admin",
      updatedAt: now,
    },
    {
      id: "file_emiliano_medico",
      beneficiaryName: "Emiliano Cruz",
      fileName: "nota-medica.txt",
      mimeType: "text/plain",
      ...encryptSeedFile(
        "Nota medica: alergia alimentaria reportada. Requiere aviso previo en talleres con refrigerio.",
      ),
      createdAt: now,
      createdByUserId: "usr_admin",
      updatedAt: now,
    },
  ];
}

export const usersRepository = createJsonRepository<UserRecord>("users.json", seedUsers);
export const certificatesRepository = createJsonRepository<CertificateRecord>(
  "certificates.json",
  seedCertificates,
);
export const documentsRepository = createJsonRepository<InstitutionalDocumentRecord>(
  "documents.json",
  seedDocuments,
);
export const secureFilesRepository = createJsonRepository<SecureFileRecord>("files.json", seedSecureFiles);
export const auditLogsRepository = createJsonRepository<AuditLogRecord>("audit-logs.json", () => []);
