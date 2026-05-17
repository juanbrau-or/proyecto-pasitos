import type { AuthSession, UserRole } from "@/types/auth";

const SESSION_COOKIE_NAME = "pasitos_session";
const SESSION_TTL_SECONDS = 60 * 60 * 8;
const encoder = new TextEncoder();

interface SessionClaims {
  userId: string;
  role: UserRole;
  name: string;
  email: string;
  expiresAt: string;
}

export const sessionCookieName = SESSION_COOKIE_NAME;
export const sessionTtlSeconds = SESSION_TTL_SECONDS;

function getSessionSecret(): string {
  return process.env.PASITOS_SESSION_SECRET ?? "pasitos-dev-session-secret-change-before-production";
}

function base64UrlEncode(input: string | Uint8Array): string {
  const bytes = typeof input === "string" ? encoder.encode(input) : input;
  let binary = "";
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function base64UrlDecodeToString(input: string): string {
  const normalized = input.replaceAll("-", "+").replaceAll("_", "/");
  const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), "=");
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

async function hmacSha256(payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(getSessionSecret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
  return base64UrlEncode(new Uint8Array(signature));
}

function constantTimeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) {
    return false;
  }

  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
}

function isSessionClaims(value: unknown): value is SessionClaims {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const candidate = value as Partial<SessionClaims>;
  return (
    typeof candidate.userId === "string" &&
    typeof candidate.name === "string" &&
    typeof candidate.email === "string" &&
    typeof candidate.expiresAt === "string" &&
    (candidate.role === "ADMIN" || candidate.role === "STAFF" || candidate.role === "DIRECTOR")
  );
}

export async function createSessionToken(session: Omit<AuthSession, "expiresAt">): Promise<string> {
  const claims: SessionClaims = {
    ...session,
    expiresAt: new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString(),
  };
  const payload = base64UrlEncode(JSON.stringify(claims));
  const signature = await hmacSha256(payload);
  return `${payload}.${signature}`;
}

export async function verifySessionToken(token: string | undefined): Promise<AuthSession | null> {
  if (token === undefined || token.trim() === "") {
    return null;
  }

  const [payload, signature] = token.split(".");
  if (payload === undefined || signature === undefined) {
    return null;
  }

  const expected = await hmacSha256(payload);
  if (!constantTimeEqual(signature, expected)) {
    return null;
  }

  try {
    const parsed: unknown = JSON.parse(base64UrlDecodeToString(payload));
    if (!isSessionClaims(parsed) || Number.isNaN(Date.parse(parsed.expiresAt))) {
      return null;
    }

    if (new Date(parsed.expiresAt).getTime() <= Date.now()) {
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}
