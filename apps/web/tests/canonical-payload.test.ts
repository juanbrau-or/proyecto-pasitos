import { beforeEach, describe, expect, it, vi } from "vitest";

const { findUnique } = vi.hoisted(() => ({ findUnique: vi.fn() }));

vi.mock("@/lib/db/prisma", () => ({
  prisma: { certificate: { findUnique } },
}));

import {
  buildCertificateCanonicalPayload,
  calculateCanonicalPayloadHash,
  generateCertificateId,
} from "@/lib/certificates";
import { sha256Hex } from "@/lib/hash";

type CanonicalSource = Parameters<typeof buildCertificateCanonicalPayload>[0];

const baseInput: CanonicalSource = {
  certificateId: "ABCDEFGHJKLMNPQR",
  studentName: "Ana López Pérez",
  firstName: "  Ana ",
  lastName: "López   Pérez",
  birthDate: "2001-05-10",
  curp: "lopa010510mdfprn09",
  email: " Ana@Example.COM ",
  course: " Puericultura ",
  courseStartDate: "2026-02-01",
  courseEndDate: null,
  grade: "95.5",
  result: "acreditado",
  observations: "",
  issueDate: "2026-06-01T00:00:00.000Z",
  expiresAt: null,
  createdByUserId: "user_staff",
  signedByUserId: "user_admin",
  signedAt: "2026-06-02T10:00:00.000Z",
};

describe("buildCertificateCanonicalPayload", () => {
  it("produces compact JSON with sorted keys and a version tag", () => {
    const payload = buildCertificateCanonicalPayload(baseInput);
    const parsed = JSON.parse(payload) as Record<string, unknown>;

    expect(parsed.version).toBe("certificate-v2");
    expect(Object.keys(parsed)).toEqual([...Object.keys(parsed)].sort());
    expect(payload).toBe(JSON.stringify(parsed));
  });

  it("normalizes identity, course, grade and result fields", () => {
    const parsed = JSON.parse(buildCertificateCanonicalPayload(baseInput)) as Record<string, unknown>;

    expect(parsed).toMatchObject({
      certificateId: "ABCDEFGHJKLMNPQR",
      firstName: "Ana",
      lastName: "López Pérez",
      birthDate: "2001-05-10T00:00:00.000Z",
      curp: "LOPA010510MDFPRN09",
      email: "ana@example.com",
      course: "Puericultura",
      courseStartDate: "2026-02-01T00:00:00.000Z",
      courseEndDate: null,
      grade: "95.50",
      result: "ACREDITADO",
      observations: null,
      expiresAt: null,
      createdByUserId: "user_staff",
      signedByUserId: "user_admin",
      signedAt: "2026-06-02T10:00:00.000Z",
    });
  });

  it("is deterministic regardless of input key order", () => {
    const reordered = Object.fromEntries(Object.entries(baseInput).reverse()) as CanonicalSource;

    expect(buildCertificateCanonicalPayload(reordered)).toBe(buildCertificateCanonicalPayload(baseInput));
  });

  it("changes when any signed field changes", () => {
    const original = buildCertificateCanonicalPayload(baseInput);

    expect(buildCertificateCanonicalPayload({ ...baseInput, grade: "95.4" })).not.toBe(original);
    expect(buildCertificateCanonicalPayload({ ...baseInput, course: "Primeros auxilios" })).not.toBe(original);
    expect(buildCertificateCanonicalPayload({ ...baseInput, signedByUserId: "user_admin_2" })).not.toBe(original);
  });

  it("hashes the exact payload string with SHA-256", () => {
    const payload = buildCertificateCanonicalPayload(baseInput);
    const hash = calculateCanonicalPayloadHash(payload);

    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).toBe(sha256Hex(payload));
  });

  it("requires signer, signing date and certificate id", () => {
    expect(() => buildCertificateCanonicalPayload({ ...baseInput, signedByUserId: null })).toThrow(/firmante/);
    expect(() => buildCertificateCanonicalPayload({ ...baseInput, signedAt: null })).toThrow(/fecha de firma/);
    expect(() => buildCertificateCanonicalPayload({ ...baseInput, certificateId: undefined })).toThrow(/ID del certificado/);
  });
});

describe("generateCertificateId", () => {
  beforeEach(() => {
    findUnique.mockReset();
  });

  it("returns 16 uppercase alphanumeric characters without ambiguous ones", async () => {
    findUnique.mockResolvedValue(null);

    const ids = await Promise.all(Array.from({ length: 50 }, () => generateCertificateId()));

    for (const id of ids) {
      expect(id).toMatch(/^[A-Z0-9]{16}$/);
      expect(id).not.toMatch(/[IO01]/);
    }
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("retries when the generated id already exists", async () => {
    findUnique.mockResolvedValueOnce({ id: "TAKEN" }).mockResolvedValueOnce(null);

    const id = await generateCertificateId();

    expect(id).toMatch(/^[A-Z0-9]{16}$/);
    expect(findUnique).toHaveBeenCalledTimes(2);
  });

  it("gives up after repeated collisions", async () => {
    findUnique.mockResolvedValue({ id: "TAKEN" });

    await expect(generateCertificateId()).rejects.toThrow(/folio único/);
    expect(findUnique).toHaveBeenCalledTimes(10);
  });
});
