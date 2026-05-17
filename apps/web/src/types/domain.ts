import type { UserRole } from "./auth";

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  passwordHash: string;
  active: boolean;
  createdAt: string;
}

export interface CertificateRecord {
  id: string;
  studentName: string;
  course: string;
  issueDate: string;
  issuedByUserId: string;
  qrCodeUrl: string;
  pdfBase64: string;
  pdfStorageKey: string | null;
}

export type DocumentStatus = "PENDING" | "SIGNED";

export interface InstitutionalDocumentRecord {
  id: string;
  title: string;
  documentType: "AGREEMENT" | "LETTER";
  content: string;
  contentHash: string;
  status: DocumentStatus;
  createdAt: string;
  signedAt: string | null;
  signedByDirectorId: string | null;
  signatureHash: string | null;
}

export interface SecureFileRecord {
  id: string;
  beneficiaryName: string;
  fileName: string;
  mimeType: string;
  storageKey: string;
  encryptedMetadataBase64: string;
  ivBase64: string;
  authTagBase64: string;
  createdAt: string;
  createdByUserId: string;
  updatedAt: string;
}

export type AuditAction = "READ" | "WRITE" | "DELETE" | "SIGN_DOCUMENT" | "CREATE_CERTIFICATE";
export type AuditStatus = "SUCCESS" | "DENIED";

export interface AuditLogRecord {
  id: string;
  timestamp: string;
  userId: string;
  userRole: UserRole;
  action: AuditAction;
  resourceId: string;
  status: AuditStatus;
}

export interface SignedFileAccess {
  record: SecureFileRecord;
  signedUrl: string | null;
  expiresAt: string | null;
}

export type ActionResult<TData> =
  | {
      success: true;
      data: TData;
    }
  | {
      success: false;
      error: string;
    };
