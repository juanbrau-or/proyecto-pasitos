import { prisma } from "@/lib/db/prisma";

export async function getDashboardMetrics() {
  const now = new Date();
  const [
    certificates,
    activeCertificates,
    expiredCertificates,
    secureFiles,
    documents,
    pendingDocuments,
    signedDocuments,
    rejectedDocuments,
    auditSuccess,
    auditDenied,
  ] = await Promise.all([
    prisma.certificate.count({ where: { deletedAt: null } }),
    prisma.certificate.count({ where: { OR: [{ expiresAt: null }, { expiresAt: { gte: now } }], revokedAt: null, deletedAt: null, status: "SIGNED" } }),
    prisma.certificate.count({ where: { expiresAt: { lt: now }, deletedAt: null, status: "SIGNED" } }),
    prisma.secureFile.count({ where: { deletedAt: null } }),
    prisma.document.count(),
    prisma.document.count({ where: { status: "PENDING_SIGNATURE" } }),
    prisma.document.count({ where: { status: "SIGNED" } }),
    prisma.document.count({ where: { status: "REJECTED" } }),
    prisma.auditLog.count({ where: { status: "SUCCESS" } }),
    prisma.auditLog.count({ where: { status: "DENIED" } }),
  ]);

  return {
    certificates,
    activeCertificates,
    expiredCertificates,
    secureFiles,
    documents,
    pendingDocuments,
    signedDocuments,
    rejectedDocuments,
    auditSuccess,
    auditDenied,
  };
}

export async function getRecentActivity(limit = 8) {
  return prisma.auditLog.findMany({
    orderBy: { timestamp: "desc" },
    take: limit,
  });
}
