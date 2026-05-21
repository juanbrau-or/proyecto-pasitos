import type { Role } from "@/lib/rbac";

export const AUTH_COOKIE = "pasitos_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 8;

export interface SessionPayload {
  userId: string;
  name: string;
  email: string;
  role: Role;
  exp: number;
}

export function getAuthSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (secret && secret.length >= 16) return secret;
  return "dev-only-pasitos-auth-secret-change-me";
}
