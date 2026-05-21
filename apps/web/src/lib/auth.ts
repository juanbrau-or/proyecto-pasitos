import { redirect } from "next/navigation";
import { prisma } from "@/lib/db/prisma";
import { can, isRole, type Permission, type Role } from "@/lib/rbac";
import { getSessionPayload } from "@/lib/session";
import { recordAudit } from "@/lib/audit";

export interface CurrentUser {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export class PermissionError extends Error {
  constructor(message = "No tienes permisos para realizar esta accion.") {
    super(message);
    this.name = "PermissionError";
  }
}

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const session = await getSessionPayload();
  if (!session) return null;

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { id: true, name: true, email: true, role: true, active: true },
  });

  if (!user?.active || !isRole(user.role)) return null;
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requirePermission(
  permission: Permission,
  options?: { resourceType?: string; resourceId?: string | null; detail?: string },
): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) {
    await recordAudit({
      actor: null,
      action: "PERMISSION_DENIED",
      resourceType: options?.resourceType ?? "system",
      resourceId: options?.resourceId ?? null,
      status: "DENIED",
      detail: options?.detail ?? `Missing session for ${permission}`,
    });
    throw new PermissionError("Debes iniciar sesion.");
  }

  if (!can(user.role, permission)) {
    await recordAudit({
      actor: user,
      action: "PERMISSION_DENIED",
      resourceType: options?.resourceType ?? "system",
      resourceId: options?.resourceId ?? null,
      status: "DENIED",
      detail: options?.detail ?? `Denied permission ${permission}`,
    });
    throw new PermissionError();
  }

  return user;
}

export async function requirePagePermission(permission: Permission): Promise<CurrentUser> {
  try {
    return await requirePermission(permission, { resourceType: "page", detail: `Open page requiring ${permission}` });
  } catch {
    redirect("/dashboard?denied=1");
  }
}
