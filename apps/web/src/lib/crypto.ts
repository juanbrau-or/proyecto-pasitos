import { createHash, randomBytes, scryptSync, timingSafeEqual } from "crypto";

const textEncoder = new TextEncoder();

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("base64url");
  const hash = scryptSync(password, salt, 64).toString("base64url");
  return `${salt}.${hash}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, hash] = storedHash.split(".");
  if (salt === undefined || hash === undefined) {
    return false;
  }

  const candidate = scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, "base64url");
  return candidate.byteLength === expected.byteLength && timingSafeEqual(candidate, expected);
}

export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", textEncoder.encode(input));
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export function sha256HexSync(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

export function base64ToBytes(value: string): Uint8Array {
  return Uint8Array.from(Buffer.from(value, "base64"));
}

export function bytesToBase64(value: Uint8Array): string {
  return Buffer.from(value).toString("base64");
}
