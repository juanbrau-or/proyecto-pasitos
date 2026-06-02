import { prisma } from "@/lib/db/prisma";
import { randomId } from "@/lib/hash";
import type { Role } from "@/lib/rbac";
import type { AuditStatus } from "@/types/domain";

export type AuditAction =
  | "AUTH_LOGIN"
  | "AUTH_LOGOUT"
  | "CERTIFICATE_ISSUE"
  | "CERTIFICATE_BATCH_ISSUE"
  | "CERTIFICATE_SIGN"
  | "CERTIFICATE_BATCH_SIGN"
  | "REJECT_CERTIFICATE"
  | "REVOKE_CERTIFICATE"
  | "DELETE_CERTIFICATE"
  | "CERTIFICATE_VERIFY"
  | "CERTIFICATE_PDF_INLINE_VIEW"
  | "CERTIFICATE_PDF_DOWNLOAD"
  | "CREATE_FOLDER"
  | "RENAME_FOLDER"
  | "MOVE_FOLDER"
  | "DELETE_FOLDER"
  | "MOVE_SECURE_FILE"
  | "SECURE_FILE_UPLOAD"
  | "SECURE_FILE_PREVIEW"
  | "SECURE_FILE_DOWNLOAD"
  | "DELETE_SECURE_FILE"
  | "SECURE_FILE_METADATA_READ"
  | "ANALYTICS_READ"
  | "AUDIT_READ"
  | "CREATE_USER"
  | "UPDATE_USER_ROLE"
  | "DISABLE_USER"
  | "ENABLE_USER"
  | "PERMISSION_DENIED";

export interface AuditActor {
  id: string;
  name: string;
  role: Role;
}

export async function recordAudit(input: {
  actor?: AuditActor | null;
  action: AuditAction;
  resourceType: string;
  resourceId?: string | null;
  status: AuditStatus;
  detail?: string;
}): Promise<void> {
  await prisma.auditLog.create({
    data: {
      id: randomId("audit"),
      userId: input.actor?.id ?? null,
      userName: input.actor?.name ?? null,
      userRole: input.actor?.role ?? null,
      action: input.action,
      resourceType: input.resourceType,
      resourceId: input.resourceId ?? null,
      status: input.status,
      detail: input.detail ?? null,
    },
  });
}
