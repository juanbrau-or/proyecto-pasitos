import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createSessionToken, sessionCookieName, sessionTtlSeconds, verifySessionToken } from "@/lib/session-token";
import { usersRepository } from "@/lib/db/repositories";
import { verifyPassword } from "@/lib/crypto";
import type { AuthSession, LoginCredentials, UserRole } from "@/types/auth";
import type { UserRecord } from "@/types/domain";

export class AuthorizationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuthorizationError";
  }
}

export async function getCurrentSession(): Promise<AuthSession | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(sessionCookieName)?.value;
  return verifySessionToken(token);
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

export async function authenticate(credentials: LoginCredentials): Promise<AuthSession | null> {
  const users = await usersRepository.findMany();
  const normalizedEmail = credentials.email.trim().toLowerCase();
  const user = users.find((candidate) => candidate.email.toLowerCase() === normalizedEmail && candidate.active);

  if (user === undefined || !verifyPassword(credentials.password, user.passwordHash)) {
    return null;
  }

  return {
    userId: user.id,
    role: user.role,
    name: user.name,
    email: user.email,
    expiresAt: new Date(Date.now() + sessionTtlSeconds * 1000).toISOString(),
  };
}

export async function createSessionCookie(session: Omit<AuthSession, "expiresAt">): Promise<void> {
  const token = await createSessionToken(session);
  const cookieStore = await cookies();
  cookieStore.set(sessionCookieName, token, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    maxAge: sessionTtlSeconds,
    path: "/",
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(sessionCookieName);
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
