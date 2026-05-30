import { canonicalJson } from "@/lib/hash";

export interface SigningResult {
  ok?: boolean;
  payload: string;
  signature: string;
  algorithm: string;
  keyFingerprint: string | null;
  fingerprint?: string | null;
  signedAt: string;
  mode?: string;
  payloadHash?: string;
  payloadBytes?: number;
}

export interface SignatureVerification {
  ok?: boolean;
  valid: boolean;
  fingerprint: string | null;
  status: string;
  mode?: string;
  payloadHash?: string;
  payloadBytes?: number;
  detail?: string | null;
}

function signingServiceUrl(): string {
  return (process.env.SIGNING_SERVICE_URL ?? "http://127.0.0.1:8001").replace(/\/$/, "");
}

function signingHeaders(): HeadersInit {
  const token = process.env.SIGNING_SERVICE_TOKEN;
  return {
    "content-type": "application/json",
    ...(token ? { "x-signing-token": token } : {}),
  };
}

export function canonicalPayload(payload: unknown): string {
  return typeof payload === "string" ? payload : canonicalJson(payload);
}

export async function signPayload(payload: unknown): Promise<SigningResult> {
  const canonical = canonicalPayload(payload);
  const response = await fetch(`${signingServiceUrl()}/sign`, {
    method: "POST",
    headers: signingHeaders(),
    body: JSON.stringify({ payload: canonical }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    throw new Error(`Signing service failed with HTTP ${response.status}`);
  }

  const data = (await response.json()) as SigningResult;
  return data;
}

export async function verifyPayloadSignature(payload: unknown, signature: string): Promise<SignatureVerification> {
  const canonical = canonicalPayload(payload);
  const response = await fetch(`${signingServiceUrl()}/verify-signature`, {
    method: "POST",
    headers: signingHeaders(),
    body: JSON.stringify({ payload: canonical, signature }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    throw new Error(`Signature verification failed with HTTP ${response.status}`);
  }

  return (await response.json()) as SignatureVerification;
}

export async function getInstitutionalPublicKey(): Promise<string> {
  const response = await fetch(`${signingServiceUrl()}/public-key`, {
    headers: signingHeaders(),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    throw new Error(`Public key request failed with HTTP ${response.status}`);
  }

  const data = (await response.json()) as { publicKey: string };
  return data.publicKey;
}
