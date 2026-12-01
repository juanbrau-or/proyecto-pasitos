import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db/prisma", () => ({ prisma: {} }));

import { decryptBuffer, encryptBuffer } from "@/lib/secure-files";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("AES-256-GCM secure file encryption", () => {
  const plaintext = Buffer.from("Expediente confidencial: datos de prueba ñáé", "utf8");

  it("round-trips the original bytes", () => {
    const { encrypted, ivBase64, authTagBase64 } = encryptBuffer(plaintext);

    expect(encrypted.equals(plaintext)).toBe(false);
    expect(decryptBuffer(encrypted, ivBase64, authTagBase64).equals(plaintext)).toBe(true);
  });

  it("uses a 12-byte IV and a 16-byte auth tag", () => {
    const { ivBase64, authTagBase64 } = encryptBuffer(plaintext);

    expect(Buffer.from(ivBase64, "base64")).toHaveLength(12);
    expect(Buffer.from(authTagBase64, "base64")).toHaveLength(16);
  });

  it("uses a fresh IV for every encryption", () => {
    const first = encryptBuffer(plaintext);
    const second = encryptBuffer(plaintext);

    expect(first.ivBase64).not.toBe(second.ivBase64);
    expect(first.encrypted.equals(second.encrypted)).toBe(false);
  });

  it("round-trips an empty file", () => {
    const { encrypted, ivBase64, authTagBase64 } = encryptBuffer(Buffer.alloc(0));

    expect(decryptBuffer(encrypted, ivBase64, authTagBase64)).toHaveLength(0);
  });

  it("rejects tampered ciphertext", () => {
    const { encrypted, ivBase64, authTagBase64 } = encryptBuffer(plaintext);
    const tampered = Buffer.from(encrypted);
    tampered[0] ^= 0xff;

    expect(() => decryptBuffer(tampered, ivBase64, authTagBase64)).toThrow();
  });

  it("rejects a tampered auth tag", () => {
    const { encrypted, ivBase64, authTagBase64 } = encryptBuffer(plaintext);
    const tag = Buffer.from(authTagBase64, "base64");
    tag[0] ^= 0xff;

    expect(() => decryptBuffer(encrypted, ivBase64, tag.toString("base64"))).toThrow();
  });

  it("cannot decrypt with a different ENCRYPTION_KEY", () => {
    vi.stubEnv("ENCRYPTION_KEY", "first-key-for-tests-only");
    const { encrypted, ivBase64, authTagBase64 } = encryptBuffer(plaintext);

    vi.stubEnv("ENCRYPTION_KEY", "second-key-for-tests-only");

    expect(() => decryptBuffer(encrypted, ivBase64, authTagBase64)).toThrow();
  });
});
