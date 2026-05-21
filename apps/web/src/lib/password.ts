import { randomBytes, scryptSync, timingSafeEqual } from "crypto";

const KEY_LENGTH = 64;

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("base64url");
  const hash = scryptSync(password, salt, KEY_LENGTH).toString("base64url");
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [algorithm, salt, hash] = storedHash.split("$");
  if (algorithm !== "scrypt" || !salt || !hash) return false;

  const candidate = Buffer.from(scryptSync(password, salt, KEY_LENGTH).toString("base64url"));
  const expected = Buffer.from(hash);

  if (candidate.length !== expected.length) return false;
  return timingSafeEqual(candidate, expected);
}
