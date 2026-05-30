import { PrismaClient } from "@prisma/client";
import { createHash } from "crypto";

const prisma = new PrismaClient();

function sha256Hex(value) {
  return createHash("sha256").update(value).digest("hex");
}

function signingServiceConfig() {
  return {
    serviceUrl: (process.env.SIGNING_SERVICE_URL ?? "http://127.0.0.1:8001").replace(/\/$/, ""),
    token: process.env.SIGNING_SERVICE_TOKEN ?? "dev-internal-token",
  };
}

async function signingFingerprint() {
  const { serviceUrl, token } = signingServiceConfig();
  for (const endpoint of ["/fingerprint", "/public-key", "/health"]) {
    const response = await fetch(`${serviceUrl}${endpoint}`, {
      headers: { "x-signing-token": token },
      signal: AbortSignal.timeout(5000),
    });
    if (response.ok) return response.json();
  }
  throw new Error("Fingerprint request failed on /fingerprint, /public-key and /health");
}

async function verifyPayloadSignature(payload, signature) {
  const { serviceUrl, token } = signingServiceConfig();
  const response = await fetch(`${serviceUrl}/verify-signature`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-signing-token": token,
    },
    body: JSON.stringify({ payload, signature }),
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`Signature verification failed with HTTP ${response.status}`);
  return response.json();
}

async function main() {
  const certificateId = process.argv[2];
  const expectValid = process.argv.includes("--expect-valid");
  if (!certificateId) {
    console.error("Uso: pnpm --filter web verify:certificate <certificateId> [--expect-valid]");
    process.exitCode = 2;
    return;
  }

  const certificate = await prisma.certificate.findUnique({
    where: { id: certificateId },
    select: {
      id: true,
      status: true,
      signedAt: true,
      signedByUserId: true,
      canonicalPayload: true,
      canonicalPayloadHash: true,
      signature: true,
      signatureAlgorithm: true,
      signingKeyId: true,
    },
  });

  if (!certificate) {
    console.error(`Certificado no encontrado: ${certificateId}`);
    process.exitCode = 1;
    return;
  }

  const recomputedPayloadHash = certificate.canonicalPayload ? sha256Hex(certificate.canonicalPayload) : null;
  const report = {
    id: certificate.id,
    status: certificate.status,
    signedAt: certificate.signedAt?.toISOString() ?? null,
    signedByUserId: certificate.signedByUserId,
    canonicalPayloadHashStored: certificate.canonicalPayloadHash,
    canonicalPayloadHashRecomputed: recomputedPayloadHash,
    canonicalPayloadHashMatches: Boolean(
      certificate.canonicalPayloadHash &&
        recomputedPayloadHash &&
        certificate.canonicalPayloadHash === recomputedPayloadHash,
    ),
    hasCanonicalPayload: Boolean(certificate.canonicalPayload),
    hasSignature: Boolean(certificate.signature),
    signatureAlgorithm: certificate.signatureAlgorithm,
    signingKeyId: certificate.signingKeyId,
    signingServiceFingerprint: null,
    gpgVerification: null,
    mode: null,
    payloadBytes: certificate.canonicalPayload ? Buffer.byteLength(certificate.canonicalPayload, "utf8") : null,
    error: null,
  };

  try {
    report.signingServiceFingerprint = (await signingFingerprint()).fingerprint ?? null;
    if (certificate.canonicalPayload && certificate.signature) {
      report.gpgVerification = await verifyPayloadSignature(certificate.canonicalPayload, certificate.signature);
      report.mode = report.gpgVerification.mode ?? null;
    }
  } catch (error) {
    report.error = error instanceof Error ? error.message : "Unknown verification error";
  }

  console.log(JSON.stringify(report, null, 2));

  if (expectValid) {
    const valid = report.canonicalPayloadHashMatches && report.gpgVerification?.valid === true;
    if (!valid) process.exitCode = 1;
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
