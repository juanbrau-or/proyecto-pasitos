import "server-only";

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
  ];
}

function seedSecureFiles(): SecureFileRecord[] {
  return [];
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
