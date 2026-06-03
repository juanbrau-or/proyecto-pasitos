import type { CertificateStatus, AuditStatus } from "@/types/domain";
import { isRole, roleLabels, type Role } from "@/lib/rbac";

export function formatDate(date: Date | string | null | undefined): string {
  if (!date) return "Sin fecha";
  return new Intl.DateTimeFormat("es-MX", { dateStyle: "medium" }).format(new Date(date));
}

export function formatDateTime(date: Date | string | null | undefined): string {
  if (!date) return "Sin fecha";
  return new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeStyle: "short" }).format(new Date(date));
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function formatCertificateStatus(status: CertificateStatus | string): string {
  return {
    PENDING_SIGNATURE: "Pendiente de firma",
    VALID: "Vigente",
    EXPIRED: "Vencido",
    REVOKED: "Revocado",
    REJECTED: "Rechazado",
    DELETED: "Eliminado",
    NOT_FOUND: "No encontrado",
    SIGNED: "Firmado",
  }[status] ?? humanizeEnum(status);
}

export function formatAuditStatus(status: AuditStatus | string): string {
  return {
    SUCCESS: "Exitoso",
    DENIED: "Denegado",
    ERROR: "Error",
  }[status] ?? humanizeEnum(status);
}

export function formatResult(result: string | null | undefined): string {
  const normalized = String(result ?? "PENDIENTE");
  return {
    ACREDITADO: "Acreditado",
    NO_ACREDITADO: "No acreditado",
    PENDIENTE: "Pendiente",
  }[normalized] ?? humanizeEnum(normalized);
}

export function formatRole(role: Role | string | null | undefined): string {
  if (isRole(role)) return roleLabels[role];
  return role ? humanizeEnum(role) : "Sin rol";
}

export function formatAuditAction(action: string): string {
  return {
    AUTH_LOGIN: "Inicio de sesión",
    AUTH_LOGOUT: "Cierre de sesión",
    CERTIFICATE_ISSUE: "Emisión de certificado",
    CERTIFICATE_BATCH_ISSUE: "Emisión en lote",
    CERTIFICATE_SIGN: "Firma de certificado",
    CERTIFICATE_BATCH_SIGN: "Firma en lote",
    REJECT_CERTIFICATE: "Rechazo de certificado",
    REVOKE_CERTIFICATE: "Revocación de certificado",
    DELETE_CERTIFICATE: "Eliminación de certificado",
    CERTIFICATE_VERIFY: "Verificación de certificado",
    CERTIFICATE_PDF_INLINE_VIEW: "Vista de PDF",
    CERTIFICATE_PDF_DOWNLOAD: "Descarga de PDF",
    CREATE_FOLDER: "Creación de carpeta",
    RENAME_FOLDER: "Renombrado de carpeta",
    MOVE_FOLDER: "Movimiento de carpeta",
    DELETE_FOLDER: "Eliminación de carpeta",
    MOVE_SECURE_FILE: "Movimiento de expediente",
    SECURE_FILE_UPLOAD: "Carga de expediente",
    SECURE_FILE_PREVIEW: "Vista previa de expediente",
    SECURE_FILE_DOWNLOAD: "Descarga de expediente",
    DELETE_SECURE_FILE: "Eliminación de expediente",
    SECURE_FILE_METADATA_READ: "Consulta de expedientes",
    ANALYTICS_READ: "Consulta de analítica",
    AUDIT_READ: "Consulta de auditoría",
    CREATE_USER: "Creación de usuario",
    UPDATE_USER_ROLE: "Cambio de rol",
    DISABLE_USER: "Desactivación de usuario",
    ENABLE_USER: "Activación de usuario",
    PERMISSION_DENIED: "Acceso denegado",
  }[action] ?? humanizeEnum(action);
}

export function formatResourceType(resourceType: string): string {
  return {
    auth: "Autenticación",
    certificate: "Certificado",
    secure_file: "Expediente",
    secure_folder: "Carpeta",
    analytics: "Analítica",
    audit: "Auditoría",
    user: "Usuario",
  }[resourceType] ?? humanizeEnum(resourceType);
}

export function formatChartLabel(value: string | number | null | undefined): string {
  const text = String(value ?? "").trim();
  if (!text) return "";
  const explicit =
    formatCertificateStatus(text) !== humanizeEnum(text)
      ? formatCertificateStatus(text)
      : formatAuditStatus(text) !== humanizeEnum(text)
        ? formatAuditStatus(text)
        : formatResult(text) !== humanizeEnum(text)
          ? formatResult(text)
          : null;
  const label = explicit ?? humanizeEnum(text);
  return label.charAt(0).toUpperCase() + label.slice(1).toLowerCase();
}

export function humanizeEnum(value: string): string {
  return value
    .toLowerCase()
    .split(/[_\s-]+/g)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}
