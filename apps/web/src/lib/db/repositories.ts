import "server-only";

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { hashPassword, sha256HexSync } from "@/lib/crypto";
import type {
  AuditLogRecord,
  CertificateRecord,
  InstitutionalDocumentRecord,
  SecureFileRecord,
  UserRecord,
} from "@/types/domain";

type Identifiable = { id: string };

export interface Repository<TRecord extends Identifiable> {
  findMany: () => Promise<TRecord[]>;
  findById: (id: string) => Promise<TRecord | null>;
  create: (record: TRecord) => Promise<TRecord>;
  update: (id: string, patch: Partial<Omit<TRecord, "id">>) => Promise<TRecord | null>;
}

const bootTime = new Date("2026-05-17T05:25:21.836Z").toISOString();

function toIso(value: Date | string | null): string | null {
  if (value === null) {
    return null;
  }
  return value instanceof Date ? value.toISOString() : value;
}

function normalizeDbError(error: unknown): Error {
  return error instanceof Error ? error : new Error("Error desconocido de base de datos.");
}

async function withGracefulDb<TValue>(
  operation: () => Promise<TValue>,
  fallback: () => TValue | Promise<TValue>,
): Promise<TValue> {
  if (process.env.DATABASE_URL === undefined || process.env.DATABASE_URL.trim() === "") {
    return Promise.resolve(fallback());
  }

  try {
    return await operation();
  } catch (error) {
    console.error("[pasitos-db] Prisma unavailable, using degraded in-memory data.", normalizeDbError(error).message);
    return Promise.resolve(fallback());
  }
}

function seedUsers(): UserRecord[] {
  return [
    {
      id: "usr_admin",
      name: "Admin Pasitos",
      email: "admin@pasitos.local",
      role: "ADMIN",
      passwordHash: hashPassword("pasitos-admin"),
      active: true,
      createdAt: bootTime,
    },
    {
      id: "usr_staff",
      name: "Staff Administrativo",
      email: "staff@pasitos.local",
      role: "STAFF",
      passwordHash: hashPassword("pasitos-staff"),
      active: true,
      createdAt: bootTime,
    },
    {
      id: "usr_director",
      name: "Directora Pasitos",
      email: "directora@pasitos.local",
      role: "DIRECTOR",
      passwordHash: hashPassword("pasitos-director"),
      active: true,
      createdAt: bootTime,
    },
  ];
}

function seedCertificates(): CertificateRecord[] {
  return [
    {
      id: "cert_demo_pasitos",
      studentName: "Sofia Hernandez",
      course: "Taller de Estimulacion Temprana",
      issueDate: bootTime,
      issuedByUserId: "usr_staff",
      qrCodeUrl: "http://localhost:3000/verify/cert_demo_pasitos",
      pdfBase64: "",
      pdfStorageKey: null,
    },
    {
      id: "cert_demo_lectoescritura",
      studentName: "Diego Ramirez",
      course: "Programa de Lectoescritura Inicial",
      issueDate: bootTime,
      issuedByUserId: "usr_staff",
      qrCodeUrl: "http://localhost:3000/verify/cert_demo_lectoescritura",
      pdfBase64: "",
      pdfStorageKey: null,
    },
    {
      id: "cert_demo_familias",
      studentName: "Valentina Lopez",
      course: "Acompanamiento Familiar y Crianza Positiva",
      issueDate: bootTime,
      issuedByUserId: "usr_admin",
      qrCodeUrl: "http://localhost:3000/verify/cert_demo_familias",
      pdfBase64: "",
      pdfStorageKey: null,
    },
    {
      id: "cert_demo_motricidad",
      studentName: "Nicolas Perez",
      course: "Taller de Motricidad y Juego",
      issueDate: bootTime,
      issuedByUserId: "usr_staff",
      qrCodeUrl: "http://localhost:3000/verify/cert_demo_motricidad",
      pdfBase64: "",
      pdfStorageKey: null,
    },
  ];
}

function seedDocuments(): InstitutionalDocumentRecord[] {
  const documents = [
    {
      id: "doc_convenio_001",
      title: "Convenio de colaboracion comunitaria",
      documentType: "AGREEMENT" as const,
      content:
        "Convenio institucional entre Pasitos y aliados comunitarios para coordinar actividades de atencion, formacion y seguimiento.",
    },
    {
      id: "doc_carta_001",
      title: "Carta institucional de acreditacion",
      documentType: "LETTER" as const,
      content:
        "Carta oficial que acredita la participacion de Pasitos en programas de apoyo a beneficiarios y familias.",
    },
    {
      id: "doc_convenio_002",
      title: "Convenio de resguardo de datos sensibles",
      documentType: "AGREEMENT" as const,
      content:
        "Acuerdo interno para regular el acceso a expedientes de beneficiarios, bitacoras de auditoria y protocolos de confidencialidad.",
    },
    {
      id: "doc_carta_002",
      title: "Carta de autorizacion para talleres externos",
      documentType: "LETTER" as const,
      content:
        "Carta institucional para autorizar actividades formativas fuera de sede con acompanamiento administrativo y supervision directiva.",
    },
  ];

  return documents.map((document) => ({
    ...document,
    status: "PENDING",
    contentHash: sha256HexSync(document.content),
    createdAt: bootTime,
    signedAt: null,
    signedByDirectorId: null,
    signatureHash: null,
  }));
}

function seedSecureFiles(): SecureFileRecord[] {
  return [
    {
      id: "file_mateo_historial",
      beneficiaryName: "Mateo Garcia",
      fileName: "historial-inicial.txt",
      mimeType: "text/plain",
      storageKey: "demo/file_mateo_historial.enc",
      encryptedMetadataBase64: "RGVtbyBjaWZyYWRvIGRlIGhpc3RvcmlhbCBpbmljaWFs",
      ivBase64: "ZGVtby1pdi0xMjM0NTY=",
      authTagBase64: "ZGVtby1hdXRoLXRhZy0xMjM=",
      createdAt: bootTime,
      createdByUserId: "usr_staff",
      updatedAt: bootTime,
    },
    {
      id: "file_lucia_identidad",
      beneficiaryName: "Lucia Torres",
      fileName: "identificacion-responsable.txt",
      mimeType: "text/plain",
      storageKey: "demo/file_lucia_identidad.enc",
      encryptedMetadataBase64: "RGVtbyBjaWZyYWRvIGRlIGlkZW50aWRhZA==",
      ivBase64: "ZGVtby1pdi0xMjM0NTc=",
      authTagBase64: "ZGVtby1hdXRoLXRhZy0xMjQ=",
      createdAt: bootTime,
      createdByUserId: "usr_admin",
      updatedAt: bootTime,
    },
    {
      id: "file_emiliano_medico",
      beneficiaryName: "Emiliano Cruz",
      fileName: "nota-medica.txt",
      mimeType: "text/plain",
      storageKey: "demo/file_emiliano_medico.enc",
      encryptedMetadataBase64: "RGVtbyBjaWZyYWRvIGRlIG5vdGEgbWVkaWNh",
      ivBase64: "ZGVtby1pdi0xMjM0NTg=",
      authTagBase64: "ZGVtby1hdXRoLXRhZy0xMjU=",
      createdAt: bootTime,
      createdByUserId: "usr_admin",
      updatedAt: bootTime,
    },
  ];
}

function seedAuditLogs(): AuditLogRecord[] {
  return [
    {
      id: "audit_seed_cert_001",
      timestamp: bootTime,
      userId: "usr_staff",
      userRole: "STAFF",
      action: "WRITE",
      resourceId: "cert_demo_lectoescritura",
      status: "SUCCESS",
    },
    {
      id: "audit_seed_file_001",
      timestamp: bootTime,
      userId: "usr_admin",
      userRole: "ADMIN",
      action: "WRITE",
      resourceId: "file_lucia_identidad",
      status: "SUCCESS",
    },
    {
      id: "audit_seed_file_002",
      timestamp: bootTime,
      userId: "usr_director",
      userRole: "DIRECTOR",
      action: "READ",
      resourceId: "file_mateo_historial",
      status: "SUCCESS",
    },
  ];
}

const memory = {
  users: seedUsers(),
  certificates: seedCertificates(),
  documents: seedDocuments(),
  secureFiles: seedSecureFiles(),
  auditLogs: seedAuditLogs(),
};

function inMemoryRepository<TRecord extends Identifiable>(records: TRecord[]): Repository<TRecord> {
  return {
    async findMany() {
      return records;
    },
    async findById(id: string) {
      return records.find((record) => record.id === id) ?? null;
    },
    async create(record: TRecord) {
      records.push(record);
      return record;
    },
    async update(id: string, patch: Partial<Omit<TRecord, "id">>) {
      const index = records.findIndex((record) => record.id === id);
      if (index === -1) {
        return null;
      }
      const updated = { ...records[index], ...patch };
      records.splice(index, 1, updated);
      return updated;
    },
  };
}

function mapUser(user: Prisma.UserGetPayload<object>): UserRecord {
  return { ...user, createdAt: toIso(user.createdAt) ?? bootTime };
}

function mapCertificate(certificate: Prisma.CertificateGetPayload<object>): CertificateRecord {
  return { ...certificate, issueDate: toIso(certificate.issueDate) ?? bootTime };
}

function mapDocument(document: Prisma.DocumentGetPayload<object>): InstitutionalDocumentRecord {
  return {
    ...document,
    createdAt: toIso(document.createdAt) ?? bootTime,
    signedAt: toIso(document.signedAt),
  };
}

function mapSecureFile(file: Prisma.SecureFileGetPayload<object>): SecureFileRecord {
  return {
    ...file,
    createdAt: toIso(file.createdAt) ?? bootTime,
    updatedAt: toIso(file.updatedAt) ?? bootTime,
  };
}

function mapAuditLog(log: Prisma.AuditLogGetPayload<object>): AuditLogRecord {
  return { ...log, timestamp: toIso(log.timestamp) ?? bootTime };
}

export const usersRepository: Repository<UserRecord> = {
  async findMany() {
    return withGracefulDb(
      async () => (await prisma.user.findMany({ orderBy: { createdAt: "asc" } })).map(mapUser),
      () => memory.users,
    );
  },
  async findById(id) {
    return withGracefulDb(
      async () => {
        const user = await prisma.user.findUnique({ where: { id } });
        return user === null ? null : mapUser(user);
      },
      () => memory.users.find((user) => user.id === id) ?? null,
    );
  },
  async create(record) {
    return withGracefulDb(
      async () => mapUser(await prisma.user.create({ data: record })),
      () => inMemoryRepository(memory.users).create(record),
    );
  },
  async update(id, patch) {
    return withGracefulDb(
      async () => mapUser(await prisma.user.update({ where: { id }, data: patch })),
      () => inMemoryRepository(memory.users).update(id, patch),
    );
  },
};

export const certificatesRepository: Repository<CertificateRecord> = {
  async findMany() {
    return withGracefulDb(
      async () => (await prisma.certificate.findMany({ orderBy: { issueDate: "asc" } })).map(mapCertificate),
      () => memory.certificates,
    );
  },
  async findById(id) {
    return withGracefulDb(
      async () => {
        const certificate = await prisma.certificate.findUnique({ where: { id } });
        return certificate === null ? null : mapCertificate(certificate);
      },
      () => memory.certificates.find((certificate) => certificate.id === id) ?? null,
    );
  },
  async create(record) {
    return withGracefulDb(
      async () => mapCertificate(await prisma.certificate.create({ data: { ...record, issueDate: new Date(record.issueDate) } })),
      () => inMemoryRepository(memory.certificates).create(record),
    );
  },
  async update(id, patch) {
    return withGracefulDb(
      async () =>
        mapCertificate(
          await prisma.certificate.update({
            where: { id },
            data: { ...patch, issueDate: patch.issueDate === undefined ? undefined : new Date(patch.issueDate) },
          }),
        ),
      () => inMemoryRepository(memory.certificates).update(id, patch),
    );
  },
};

export const documentsRepository: Repository<InstitutionalDocumentRecord> = {
  async findMany() {
    return withGracefulDb(
      async () => (await prisma.document.findMany({ orderBy: { createdAt: "asc" } })).map(mapDocument),
      () => memory.documents,
    );
  },
  async findById(id) {
    return withGracefulDb(
      async () => {
        const document = await prisma.document.findUnique({ where: { id } });
        return document === null ? null : mapDocument(document);
      },
      () => memory.documents.find((document) => document.id === id) ?? null,
    );
  },
  async create(record) {
    return withGracefulDb(
      async () =>
        mapDocument(
          await prisma.document.create({
            data: {
              ...record,
              createdAt: new Date(record.createdAt),
              signedAt: record.signedAt === null ? null : new Date(record.signedAt),
            },
          }),
        ),
      () => inMemoryRepository(memory.documents).create(record),
    );
  },
  async update(id, patch) {
    return withGracefulDb(
      async () =>
        mapDocument(
          await prisma.document.update({
            where: { id },
            data: {
              ...patch,
              createdAt: patch.createdAt === undefined ? undefined : new Date(patch.createdAt),
              signedAt: patch.signedAt === undefined || patch.signedAt === null ? patch.signedAt : new Date(patch.signedAt),
            },
          }),
        ),
      () => inMemoryRepository(memory.documents).update(id, patch),
    );
  },
};

export const secureFilesRepository: Repository<SecureFileRecord> = {
  async findMany() {
    return withGracefulDb(
      async () => (await prisma.secureFile.findMany({ orderBy: { createdAt: "asc" } })).map(mapSecureFile),
      () => memory.secureFiles,
    );
  },
  async findById(id) {
    return withGracefulDb(
      async () => {
        const file = await prisma.secureFile.findUnique({ where: { id } });
        return file === null ? null : mapSecureFile(file);
      },
      () => memory.secureFiles.find((file) => file.id === id) ?? null,
    );
  },
  async create(record) {
    return withGracefulDb(
      async () =>
        mapSecureFile(
          await prisma.secureFile.create({
            data: {
              ...record,
              createdAt: new Date(record.createdAt),
              updatedAt: new Date(record.updatedAt),
            },
          }),
        ),
      () => inMemoryRepository(memory.secureFiles).create(record),
    );
  },
  async update(id, patch) {
    return withGracefulDb(
      async () =>
        mapSecureFile(
          await prisma.secureFile.update({
            where: { id },
            data: {
              ...patch,
              createdAt: patch.createdAt === undefined ? undefined : new Date(patch.createdAt),
              updatedAt: patch.updatedAt === undefined ? undefined : new Date(patch.updatedAt),
            },
          }),
        ),
      () => inMemoryRepository(memory.secureFiles).update(id, patch),
    );
  },
};

export const auditLogsRepository: Repository<AuditLogRecord> = {
  async findMany() {
    return withGracefulDb(
      async () => (await prisma.auditLog.findMany({ orderBy: { timestamp: "asc" } })).map(mapAuditLog),
      () => memory.auditLogs,
    );
  },
  async findById(id) {
    return withGracefulDb(
      async () => {
        const log = await prisma.auditLog.findUnique({ where: { id } });
        return log === null ? null : mapAuditLog(log);
      },
      () => memory.auditLogs.find((log) => log.id === id) ?? null,
    );
  },
  async create(record) {
    return withGracefulDb(
      async () => mapAuditLog(await prisma.auditLog.create({ data: { ...record, timestamp: new Date(record.timestamp) } })),
      () => inMemoryRepository(memory.auditLogs).create(record),
    );
  },
  async update(id, patch) {
    return withGracefulDb(
      async () =>
        mapAuditLog(
          await prisma.auditLog.update({
            where: { id },
            data: { ...patch, timestamp: patch.timestamp === undefined ? undefined : new Date(patch.timestamp) },
          }),
        ),
      () => inMemoryRepository(memory.auditLogs).update(id, patch),
    );
  },
};
