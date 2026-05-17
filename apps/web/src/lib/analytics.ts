import "server-only";

import { prisma } from "@/lib/db/prisma";

export interface MonthlyCertificatePoint {
  month: string;
  count: number;
}

export interface AnalyticsSnapshot {
  generatedAt: string;
  kpis: {
    secureFilesTotal: number;
    certificatesTotal: number;
    signedDocumentsTotal: number;
    pendingDocumentsTotal: number;
    deniedAuditLogsTotal: number;
  };
  monthlyCertificates: MonthlyCertificatePoint[];
  auditStatus: {
    success: number;
    denied: number;
    total: number;
    successRate: number;
    deniedRate: number;
  };
  documentCompliance: {
    signed: number;
    pending: number;
    total: number;
    completionRate: number;
  };
}

interface MonthlyCertificateRow {
  month: Date;
  count: number;
}

function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function addMonths(date: Date, months: number): Date {
  return new Date(date.getFullYear(), date.getMonth() + months, 1);
}

function formatMonthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function formatMonthLabel(date: Date): string {
  return new Intl.DateTimeFormat("es-MX", { month: "short" }).format(date).replace(".", "");
}

function percentage(part: number, total: number): number {
  if (total <= 0) {
    return 0;
  }
  return Math.round((part / total) * 100);
}

function emptySnapshot(): AnalyticsSnapshot {
  const currentMonth = startOfMonth(new Date());
  const months = Array.from({ length: 12 }, (_, index) => addMonths(currentMonth, index - 11));

  return {
    generatedAt: new Date().toISOString(),
    kpis: {
      secureFilesTotal: 0,
      certificatesTotal: 0,
      signedDocumentsTotal: 0,
      pendingDocumentsTotal: 0,
      deniedAuditLogsTotal: 0,
    },
    monthlyCertificates: months.map((month) => ({ month: formatMonthLabel(month), count: 0 })),
    auditStatus: {
      success: 0,
      denied: 0,
      total: 0,
      successRate: 0,
      deniedRate: 0,
    },
    documentCompliance: {
      signed: 0,
      pending: 0,
      total: 0,
      completionRate: 0,
    },
  };
}

export async function getAnalyticsSnapshot(): Promise<AnalyticsSnapshot> {
  const fallback = emptySnapshot();
  const currentMonth = startOfMonth(new Date());
  const firstMonth = addMonths(currentMonth, -11);

  try {
    const [
      secureFilesTotal,
      certificatesTotal,
      documentStatusGroups,
      auditStatusGroups,
      monthlyCertificateRows,
    ] = await Promise.all([
      prisma.secureFile.count(),
      prisma.certificate.count(),
      prisma.document.groupBy({
        by: ["status"],
        _count: { _all: true },
      }),
      prisma.auditLog.groupBy({
        by: ["status"],
        _count: { _all: true },
      }),
      prisma.$queryRaw<MonthlyCertificateRow[]>`
        SELECT date_trunc('month', "issueDate") AS month, COUNT(*)::int AS count
        FROM "certificates"
        WHERE "issueDate" >= ${firstMonth}
        GROUP BY month
        ORDER BY month ASC
      `,
    ]);

    const signedDocumentsTotal =
      documentStatusGroups.find((group) => group.status === "SIGNED")?._count._all ?? 0;
    const pendingDocumentsTotal =
      documentStatusGroups.find((group) => group.status === "PENDING")?._count._all ?? 0;
    const successAuditLogsTotal =
      auditStatusGroups.find((group) => group.status === "SUCCESS")?._count._all ?? 0;
    const deniedAuditLogsTotal =
      auditStatusGroups.find((group) => group.status === "DENIED")?._count._all ?? 0;
    const auditTotal = successAuditLogsTotal + deniedAuditLogsTotal;
    const documentsTotal = signedDocumentsTotal + pendingDocumentsTotal;
    const rowByMonth = new Map(
      monthlyCertificateRows.map((row) => [formatMonthKey(row.month), row.count]),
    );

    return {
      generatedAt: new Date().toISOString(),
      kpis: {
        secureFilesTotal,
        certificatesTotal,
        signedDocumentsTotal,
        pendingDocumentsTotal,
        deniedAuditLogsTotal,
      },
      monthlyCertificates: fallback.monthlyCertificates.map((point, index) => {
        const month = addMonths(firstMonth, index);
        return {
          month: point.month,
          count: rowByMonth.get(formatMonthKey(month)) ?? 0,
        };
      }),
      auditStatus: {
        success: successAuditLogsTotal,
        denied: deniedAuditLogsTotal,
        total: auditTotal,
        successRate: percentage(successAuditLogsTotal, auditTotal),
        deniedRate: percentage(deniedAuditLogsTotal, auditTotal),
      },
      documentCompliance: {
        signed: signedDocumentsTotal,
        pending: pendingDocumentsTotal,
        total: documentsTotal,
        completionRate: percentage(signedDocumentsTotal, documentsTotal),
      },
    };
  } catch (error) {
    console.error("[pasitos-analytics] Falling back to empty analytics snapshot.", error);
    return fallback;
  }
}
