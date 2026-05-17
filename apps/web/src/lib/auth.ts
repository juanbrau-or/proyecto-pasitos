import "server-only";

import { redirect } from "next/navigation";
import { auth } from "@/auth";
import type { AuthSession, UserRole } from "@/types/auth";
import type { UserRecord } from "@/types/domain";

export class AuthorizationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuthorizationError";
  }
}

export async function getCurrentSession(): Promise<AuthSession | null> {
  const session = await auth();
  if (session?.user === undefined || session.user.email === null || session.user.email === undefined) {
    return null;
  }

  return {
    userId: session.user.id,
    role: session.user.role,
    name: session.user.name ?? "Usuario Pasitos",
    email: session.user.email,
    expiresAt: session.expires,
  };
}

export async function requireSession(allowedRoles?: readonly UserRole[]): Promise<AuthSession> {
  const session = await getCurrentSession();
  if (session === null) {
    redirect("/login");
  }

  if (allowedRoles !== undefined && !allowedRoles.includes(session.role)) {
    redirect("/login");
  }

  return session;
}

export function assertApiRole(session: AuthSession | null, allowedRoles: readonly UserRole[]): AuthSession {
  if (session === null || !allowedRoles.includes(session.role)) {
    throw new AuthorizationError("No cuentas con permisos para realizar esta accion.");
  }
  return session;
}

export function redactUser(user: UserRecord): Omit<UserRecord, "passwordHash"> {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    active: user.active,
    createdAt: user.createdAt,
  };
}
