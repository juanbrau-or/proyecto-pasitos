import { prisma } from "@/lib/db/prisma";
import { certificateStatus } from "@/lib/certificates";
import { resultLabel } from "@/lib/certificate-batch";

export type PeriodKey = "1m" | "3m" | "6m" | "1y" | "all";

export const periodOptions: Array<{ value: PeriodKey; label: string }> = [
  { value: "1m", label: "Ultimo mes" },
  { value: "3m", label: "Ultimos 3 meses" },
  { value: "6m", label: "Ultimos 6 meses" },
  { value: "1y", label: "Ultimo ano" },
  { value: "all", label: "Todo" },
];

export function normalizePeriod(value: string | undefined): PeriodKey {
  return periodOptions.some((option) => option.value === value) ? (value as PeriodKey) : "3m";
}

export function periodStart(period: PeriodKey): Date | null {
  if (period === "all") return null;
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  const months = { "1m": 1, "3m": 3, "6m": 6, "1y": 12 }[period];
  date.setUTCMonth(date.getUTCMonth() - months);
  return date;
}

function monthKey(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function increment(map: Map<string, number>, key: string, amount = 1) {
  map.set(key, (map.get(key) ?? 0) + amount);
}

function mapToRows(map: Map<string, number>, limit?: number) {
  const rows = [...map.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
  return typeof limit === "number" ? rows.slice(0, limit) : rows;
}

export async function getDashboardMetrics() {
  const now = new Date();
  const [certificates, activeCertificates, expiredCertificates, pendingCertificates, secureFiles, auditSuccess, auditDenied] = await Promise.all([
    prisma.certificate.count({ where: { deletedAt: null } }),
    prisma.certificate.count({ where: { OR: [{ expiresAt: null }, { expiresAt: { gte: now } }], revokedAt: null, rejectedAt: null, deletedAt: null, status: "SIGNED" } }),
    prisma.certificate.count({ where: { expiresAt: { lt: now }, deletedAt: null, status: "SIGNED" } }),
    prisma.certificate.count({ where: { deletedAt: null, status: "PENDING_SIGNATURE" } }),
    prisma.secureFile.count({ where: { deletedAt: null } }),
    prisma.auditLog.count({ where: { status: "SUCCESS" } }),
    prisma.auditLog.count({ where: { status: "DENIED" } }),
  ]);

  return {
    certificates,
    activeCertificates,
    expiredCertificates,
    pendingCertificates,
    secureFiles,
    auditSuccess,
    auditDenied,
  };
}

export async function getAnalyticsData(period: PeriodKey) {
  const start = periodStart(period);
  const certificates = await prisma.certificate.findMany({
    where: {
      deletedAt: null,
      ...(start ? { createdAt: { gte: start } } : {}),
    },
    select: {
      status: true,
      expiresAt: true,
      revokedAt: true,
      rejectedAt: true,
      deletedAt: true,
      course: true,
      grade: true,
      result: true,
      issueDate: true,
      signedAt: true,
      createdAt: true,
    },
    orderBy: { createdAt: "asc" },
  });

  const statusMap = new Map<string, number>();
  const courseMap = new Map<string, number>();
  const resultMap = new Map<string, number>();
  const gradeMap = new Map<string, number>([
    ["0-59", 0],
    ["60-69", 0],
    ["70-79", 0],
    ["80-89", 0],
    ["90-100", 0],
  ]);
  const monthMap = new Map<string, { name: string; emitidos: number; firmados: number }>();

  for (const certificate of certificates) {
    increment(statusMap, certificateStatus(certificate));
    increment(courseMap, certificate.course);
    increment(resultMap, resultLabel(certificate.result));
    const grade = Number(certificate.grade);
    if (grade < 60) increment(gradeMap, "0-59");
    else if (grade < 70) increment(gradeMap, "60-69");
    else if (grade < 80) increment(gradeMap, "70-79");
    else if (grade < 90) increment(gradeMap, "80-89");
    else increment(gradeMap, "90-100");

    const issuedKey = monthKey(certificate.issueDate);
    const issuedRow = monthMap.get(issuedKey) ?? { name: issuedKey, emitidos: 0, firmados: 0 };
    issuedRow.emitidos += 1;
    monthMap.set(issuedKey, issuedRow);
    if (certificate.signedAt) {
      const signedKey = monthKey(certificate.signedAt);
      const signedRow = monthMap.get(signedKey) ?? { name: signedKey, emitidos: 0, firmados: 0 };
      signedRow.firmados += 1;
      monthMap.set(signedKey, signedRow);
    }
  }

  return {
    kpis: {
      certificates: certificates.length,
      activeCertificates: certificates.filter((certificate) => certificateStatus(certificate) === "VALID").length,
      expiredCertificates: certificates.filter((certificate) => certificateStatus(certificate) === "EXPIRED").length,
      pendingCertificates: certificates.filter((certificate) => certificateStatus(certificate) === "PENDING_SIGNATURE").length,
      averageGrade:
        certificates.length > 0
          ? certificates.reduce((sum, certificate) => sum + Number(certificate.grade), 0) / certificates.length
          : 0,
    },
    statusRows: mapToRows(statusMap),
    courseRows: mapToRows(courseMap, 8),
    resultRows: mapToRows(resultMap),
    gradeRows: [...gradeMap.entries()].map(([name, value]) => ({ name, value })),
    timeRows: [...monthMap.values()].sort((a, b) => a.name.localeCompare(b.name)),
  };
}

export async function getAuditAnalyticsData(period: PeriodKey, filters?: { status?: string; action?: string; resourceType?: string }) {
  const start = periodStart(period);
  const logs = await prisma.auditLog.findMany({
    where: {
      ...(start ? { timestamp: { gte: start } } : {}),
      ...(filters?.status ? { status: filters.status } : {}),
      ...(filters?.action ? { action: filters.action } : {}),
      ...(filters?.resourceType ? { resourceType: filters.resourceType } : {}),
    },
    orderBy: { timestamp: "desc" },
    take: 250,
  });

  const statusMap = new Map<string, number>();
  const actionMap = new Map<string, number>();
  const resourceMap = new Map<string, number>();
  const timeMap = new Map<string, number>();

  for (const log of logs) {
    increment(statusMap, log.status);
    increment(actionMap, log.action);
    increment(resourceMap, log.resourceType);
    increment(timeMap, monthKey(log.timestamp));
  }

  return {
    logs,
    statusRows: mapToRows(statusMap),
    actionRows: mapToRows(actionMap, 10),
    resourceRows: mapToRows(resourceMap),
    timeRows: [...timeMap.entries()]
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    actions: [...new Set(logs.map((log) => log.action))].sort(),
    resources: [...new Set(logs.map((log) => log.resourceType))].sort(),
  };
}

export async function getRecentActivity(limit = 8) {
  return prisma.auditLog.findMany({
    orderBy: { timestamp: "desc" },
    take: limit,
  });
}
