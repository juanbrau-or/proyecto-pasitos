import "server-only";

import { auditLogsRepository } from "@/lib/db/repositories";
import type { AuthSession } from "@/types/auth";
import type { AuditAction, AuditLogRecord, AuditStatus } from "@/types/domain";

export async function recordAuditLog(input: {
  session: AuthSession;
  action: AuditAction;
  resourceId: string;
  status: AuditStatus;
}): Promise<AuditLogRecord> {
  return auditLogsRepository.create({
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    userId: input.session.userId,
    userRole: input.session.role,
    action: input.action,
    resourceId: input.resourceId,
    status: input.status,
  });
}
