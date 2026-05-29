export type Role = "ADMIN" | "STAFF" | "LECTOR" | "PUBLICO";

export type Permission =
  | "LOGIN"
  | "VIEW_DASHBOARD"
  | "VIEW_SUMMARY"
  | "VIEW_ANALYTICS"
  | "VIEW_CERTIFICATES"
  | "ISSUE_CERTIFICATE"
  | "ISSUE_CERTIFICATE_BATCH"
  | "VERIFY_CERTIFICATE"
  | "DOWNLOAD_CERTIFICATE_PDF"
  | "CREATE_DOCUMENT"
  | "VIEW_DOCUMENTS"
  | "SIGN_DOCUMENT"
  | "SIGN_CERTIFICATE"
  | "REJECT_CERTIFICATE"
  | "REVOKE_CERTIFICATE"
  | "DELETE_CERTIFICATE"
  | "VIEW_FILE_METADATA"
  | "CREATE_FOLDER"
  | "UPLOAD_FILE"
  | "MOVE_SECURE_FILE"
  | "PREVIEW_FILE"
  | "DOWNLOAD_FILE"
  | "DELETE_SECURE_FILE"
  | "VIEW_AUDIT"
  | "MANAGE_USERS";

export const roleLabels: Record<Role, string> = {
  ADMIN: "Administrador",
  STAFF: "Staff",
  LECTOR: "Lector",
  PUBLICO: "Publico",
};

export const roleDescriptions: Record<Role, string> = {
  ADMIN: "Acceso completo, firma criptografica institucional y auditoria.",
  STAFF: "Operacion diaria: certificados, documentos y expedientes sin firma institucional.",
  LECTOR: "Consulta interna sin mutaciones ni acceso a contenido desencriptado.",
  PUBLICO: "Verificacion publica de certificados sin sesion.",
};

export const rolePermissions: Record<Role, Permission[]> = {
  ADMIN: [
    "LOGIN",
    "VIEW_DASHBOARD",
    "VIEW_SUMMARY",
    "VIEW_ANALYTICS",
    "VIEW_CERTIFICATES",
    "ISSUE_CERTIFICATE",
    "ISSUE_CERTIFICATE_BATCH",
    "VERIFY_CERTIFICATE",
    "DOWNLOAD_CERTIFICATE_PDF",
    "CREATE_DOCUMENT",
    "VIEW_DOCUMENTS",
    "SIGN_DOCUMENT",
    "SIGN_CERTIFICATE",
    "REJECT_CERTIFICATE",
    "REVOKE_CERTIFICATE",
    "DELETE_CERTIFICATE",
    "VIEW_FILE_METADATA",
    "CREATE_FOLDER",
    "UPLOAD_FILE",
    "MOVE_SECURE_FILE",
    "PREVIEW_FILE",
    "DOWNLOAD_FILE",
    "DELETE_SECURE_FILE",
    "VIEW_AUDIT",
    "MANAGE_USERS",
  ],
  STAFF: [
    "LOGIN",
    "VIEW_DASHBOARD",
    "VIEW_SUMMARY",
    "VIEW_ANALYTICS",
    "VIEW_CERTIFICATES",
    "ISSUE_CERTIFICATE",
    "ISSUE_CERTIFICATE_BATCH",
    "VERIFY_CERTIFICATE",
    "DOWNLOAD_CERTIFICATE_PDF",
    "CREATE_DOCUMENT",
    "VIEW_DOCUMENTS",
    "VIEW_FILE_METADATA",
    "CREATE_FOLDER",
    "UPLOAD_FILE",
    "MOVE_SECURE_FILE",
    "PREVIEW_FILE",
    "DOWNLOAD_FILE",
    "DELETE_SECURE_FILE",
  ],
  LECTOR: [
    "LOGIN",
    "VIEW_DASHBOARD",
    "VIEW_SUMMARY",
    "VIEW_ANALYTICS",
    "VIEW_CERTIFICATES",
    "VERIFY_CERTIFICATE",
    "DOWNLOAD_CERTIFICATE_PDF",
    "VIEW_DOCUMENTS",
    "VIEW_FILE_METADATA",
  ],
  PUBLICO: ["VERIFY_CERTIFICATE", "DOWNLOAD_CERTIFICATE_PDF"],
};

export function isRole(value: unknown): value is Role {
  return value === "ADMIN" || value === "STAFF" || value === "LECTOR" || value === "PUBLICO";
}

export function can(role: Role | null | undefined, permission: Permission): boolean {
  if (!role) return false;
  return rolePermissions[role]?.includes(permission) ?? false;
}

export const navItems: Array<{
  href: string;
  label: string;
  permission: Permission;
}> = [
  { href: "/dashboard", label: "Resumen", permission: "VIEW_SUMMARY" },
  { href: "/dashboard/certificates", label: "Certificados", permission: "VIEW_CERTIFICATES" },
  { href: "/dashboard/documents", label: "Documentos", permission: "VIEW_DOCUMENTS" },
  { href: "/dashboard/files", label: "Expedientes", permission: "VIEW_FILE_METADATA" },
  { href: "/dashboard/analytics", label: "Analitica", permission: "VIEW_ANALYTICS" },
  { href: "/dashboard/audit", label: "Auditoria", permission: "VIEW_AUDIT" },
  { href: "/dashboard/users", label: "Usuarios", permission: "MANAGE_USERS" },
];

export function permissionForPath(pathname: string): Permission | null {
  if (pathname === "/dashboard") return "VIEW_SUMMARY";
  if (pathname.startsWith("/dashboard/certificates")) return "VIEW_CERTIFICATES";
  if (pathname.startsWith("/dashboard/documents")) return "VIEW_DOCUMENTS";
  if (pathname.startsWith("/dashboard/files")) return "VIEW_FILE_METADATA";
  if (pathname.startsWith("/dashboard/analytics")) return "VIEW_ANALYTICS";
  if (pathname.startsWith("/dashboard/audit")) return "VIEW_AUDIT";
  if (pathname.startsWith("/dashboard/users")) return "MANAGE_USERS";
  return null;
}
