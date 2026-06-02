import { issueCertificate, signPendingCertificates, verifyCertificateCryptography } from "@/lib/certificates";
import { prisma } from "@/lib/db/prisma";
import type { AuditActor } from "@/lib/audit";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function userActor(email: string): Promise<AuditActor> {
  const user = await prisma.user.findUnique({ where: { email } });
  assert(user, `Usuario demo no encontrado: ${email}`);
  return { id: user.id, name: user.name, role: user.role as AuditActor["role"] };
}

async function removeCertificates(certificateIds: string[]) {
  if (certificateIds.length === 0) return;
  await prisma.auditLog.deleteMany({ where: { resourceId: { in: certificateIds } } });
  await prisma.certificate.deleteMany({ where: { id: { in: certificateIds } } });
}

async function removePreviousSmokeCertificates() {
  const previous = await prisma.certificate.findMany({
    where: {
      OR: [
        { curp: { in: ["AUAS000110HJCLML07", "NISS010211MJCNXF04"] } },
        { email: { in: ["smoke.admin@example.com", "smoke.staff@example.com"] } },
      ],
    },
    select: { id: true },
  });
  await removeCertificates(previous.map((certificate) => certificate.id));
}

async function assertValidSignature(certificateId: string) {
  const verification = await verifyCertificateCryptography(certificateId);
  assert(verification.found, `${certificateId}: certificado no encontrado`);
  assert(verification.valid, `${certificateId}: firma no valida (${verification.status})`);
  assert(verification.status === "valid", `${certificateId}: estado criptografico inesperado ${verification.status}`);
}

async function main() {
  const admin = await userActor("admin1@pasitos.local");
  const staff = await userActor("staff1@pasitos.local");
  const createdIds: string[] = [];

  try {
    await removePreviousSmokeCertificates();
    const adminCertificate = await issueCertificate(
      {
        firstName: "Smoke Admin",
        lastName: "Alvarez",
        birthDate: new Date("2000-01-10T00:00:00.000Z"),
        curp: "AUAS000110HJCLML07",
        email: "smoke.admin@example.com",
        course: "Prueba de firma GPG desde issueCertificate con acentos",
        courseStartDate: new Date("2026-05-01T00:00:00.000Z"),
        courseEndDate: new Date("2027-05-29T00:00:00.000Z"),
        grade: "97.50",
        result: "ACREDITADO",
        issueDate: new Date("2026-05-29T00:00:00.000Z"),
      },
      admin,
    );
    createdIds.push(adminCertificate.id);
    assert(adminCertificate.status === "SIGNED", "El certificado ADMIN no quedo SIGNED");
    assert(adminCertificate.canonicalPayload, "El certificado ADMIN no guardo canonicalPayload");
    assert(adminCertificate.signature, "El certificado ADMIN no guardo signature");
    await assertValidSignature(adminCertificate.id);

    const pendingCertificate = await issueCertificate(
      {
        firstName: "Smoke Staff",
        lastName: "Ninez",
        birthDate: new Date("2001-02-11T00:00:00.000Z"),
        curp: "NISS010211MJCNXF04",
        email: "smoke.staff@example.com",
        course: "Prueba de firma posterior con ñ",
        courseStartDate: new Date("2026-05-01T00:00:00.000Z"),
        courseEndDate: new Date("2027-05-29T00:00:00.000Z"),
        grade: "91",
        result: "ACREDITADO",
        issueDate: new Date("2026-05-29T00:00:00.000Z"),
      },
      staff,
    );
    createdIds.push(pendingCertificate.id);
    assert(pendingCertificate.status === "PENDING_SIGNATURE", "El certificado STAFF no quedo pendiente");

    const signResult = await signPendingCertificates([pendingCertificate.id], admin);
    assert(signResult.signed === 1, `Firma pendiente fallo: ${JSON.stringify(signResult.errors)}`);
    await assertValidSignature(pendingCertificate.id);

    console.log(JSON.stringify({
      ok: true,
      adminCertificateId: adminCertificate.id,
      pendingCertificateId: pendingCertificate.id,
      signedPending: signResult.signed,
    }, null, 2));
  } finally {
    await removeCertificates(createdIds);
    await prisma.$disconnect();
  }
}

main().catch(async (error) => {
  console.error(error);
  await prisma.$disconnect();
  process.exitCode = 1;
});
