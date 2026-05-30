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
    const adminCertificate = await issueCertificate(
      {
        studentName: "Smoke Admin Álvarez",
        course: "Prueba de firma GPG desde issueCertificate con acentos",
        grade: "97.50",
        issueDate: new Date("2026-05-29T00:00:00.000Z"),
        expiresAt: new Date("2027-05-29T00:00:00.000Z"),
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
        studentName: "Smoke Staff Niñez",
        course: "Prueba de firma posterior con ñ",
        grade: "91",
        issueDate: new Date("2026-05-29T00:00:00.000Z"),
        expiresAt: null,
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
