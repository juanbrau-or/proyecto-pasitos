import { prisma } from "@/lib/db/prisma";
import { certificateStatus } from "@/lib/certificates";
import { formatAuditAction, formatAuditStatus, formatCertificateStatus, formatResourceType, formatResult } from "@/lib/format";

export type PeriodUnit = "days" | "months" | "years";

export interface FlexiblePeriod {
  amount: number;
  unit: PeriodUnit;
}

export const periodUnitOptions: Array<{ value: PeriodUnit; label: string }> = [
  { value: "days", label: "días" },
  { value: "months", label: "meses" },
  { value: "years", label: "años" },
];

export function normalizeFlexiblePeriod(input: { amount?: string; unit?: string; period?: string }): FlexiblePeriod {
  if (!input.amount && input.period) {
    const legacy = {
      "1m": { amount: 1, unit: "months" },
      "3m": { amount: 3, unit: "months" },
      "6m": { amount: 6, unit: "months" },
      "1y": { amount: 1, unit: "years" },
    }[input.period] as FlexiblePeriod | undefined;
    if (legacy) return legacy;
  }

  const amount = Number(input.amount);
  const unit = periodUnitOptions.some((option) => option.value === input.unit) ? (input.unit as PeriodUnit) : "months";
  if (!Number.isInteger(amount) || amount <= 0) return { amount: 12, unit: "months" };
  return { amount, unit };
}

export function periodStart(period: FlexiblePeriod): Date {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  if (period.unit === "days") date.setUTCDate(date.getUTCDate() - period.amount);
  if (period.unit === "months") date.setUTCMonth(date.getUTCMonth() - period.amount);
  if (period.unit === "years") date.setUTCFullYear(date.getUTCFullYear() - period.amount);
  return date;
}

export function periodLabel(period: FlexiblePeriod): string {
  const unitLabel = periodUnitOptions.find((option) => option.value === period.unit)?.label ?? "meses";
  return `Últimos ${period.amount} ${unitLabel}`;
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

function groupedTopRows(map: Map<string, number>, limit: number) {
  const rows = mapToRows(map);
  if (rows.length <= limit) return rows;
  const visible = rows.slice(0, limit);
  const otherTotal = rows.slice(limit).reduce((sum, row) => sum + row.value, 0);
  return otherTotal > 0 ? [...visible, { name: "Otros", value: otherTotal }] : visible;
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

export async function getAnalyticsData(period: FlexiblePeriod) {
  const start = periodStart(period);
  const certificates = await prisma.certificate.findMany({
    where: {
      deletedAt: null,
      issueDate: { gte: start },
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
  const courseResultMap = new Map<string, { course: string; acreditados: number; noAcreditados: number; pendientes: number; total: number }>();
  const gradeMap = new Map<string, number>([
    ["0-59", 0],
    ["60-69", 0],
    ["70-79", 0],
    ["80-89", 0],
    ["90-100", 0],
  ]);
  const monthMap = new Map<string, { name: string; emitidos: number; firmados: number }>();

  for (const certificate of certificates) {
    increment(statusMap, formatCertificateStatus(certificateStatus(certificate)));
    increment(courseMap, certificate.course);
    increment(resultMap, formatResult(certificate.result));
    const courseResult = courseResultMap.get(certificate.course) ?? {
      course: certificate.course,
      acreditados: 0,
      noAcreditados: 0,
      pendientes: 0,
      total: 0,
    };
    courseResult.total += 1;
    if (certificate.result === "ACREDITADO") courseResult.acreditados += 1;
    else if (certificate.result === "NO_ACREDITADO") courseResult.noAcreditados += 1;
    else courseResult.pendientes += 1;
    courseResultMap.set(certificate.course, courseResult);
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
    courseRows: groupedTopRows(courseMap, 8),
    courseRankingRows: mapToRows(courseMap, 10),
    courseResultRows: [...courseResultMap.values()]
      .sort((a, b) => b.total - a.total || a.course.localeCompare(b.course))
      .slice(0, 8)
      .map((row) => ({
        name: row.course,
        acreditados: row.acreditados,
        "no acreditados": row.noAcreditados,
        pendientes: row.pendientes,
      })),
    resultRows: mapToRows(resultMap),
    gradeRows: [...gradeMap.entries()].map(([name, value]) => ({ name, value })),
    timeRows: [...monthMap.values()].sort((a, b) => a.name.localeCompare(b.name)),
  };
}

export async function getAuditAnalyticsData(period: FlexiblePeriod, filters?: { status?: string; action?: string; resourceType?: string }) {
  const start = periodStart(period);
  const logs = await prisma.auditLog.findMany({
    where: {
      timestamp: { gte: start },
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
    increment(statusMap, formatAuditStatus(log.status));
    increment(actionMap, formatAuditAction(log.action));
    increment(resourceMap, formatResourceType(log.resourceType));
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
