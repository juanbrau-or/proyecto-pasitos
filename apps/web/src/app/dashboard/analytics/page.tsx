import { redirect } from "next/navigation";
import { AlertTriangle, Award, BarChart3, CheckCircle2, FileCheck2, FolderLock } from "lucide-react";
import { auth } from "@/auth";
import { getAnalyticsSnapshot, type MonthlyCertificatePoint } from "@/lib/analytics";

function formatNumber(value: number): string {
  return new Intl.NumberFormat("es-MX").format(value);
}

function clampPercent(value: number): number {
  return Math.max(0, Math.min(100, value));
}

function KpiCard({
  label,
  value,
  description,
  icon: Icon,
  tone,
}: Readonly<{
  label: string;
  value: number;
  description: string;
  icon: typeof FolderLock;
  tone: "emerald" | "amber" | "blue" | "red";
}>) {
  const toneClass = {
    emerald: "bg-emerald-50 text-emerald-800",
    amber: "bg-amber-50 text-amber-800",
    blue: "bg-sky-50 text-sky-800",
    red: "bg-red-50 text-red-800",
  }[tone];

  return (
    <article className="rounded-lg border border-stone-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-stone-600">{label}</p>
          <p className="mt-3 text-3xl font-semibold text-stone-950">{formatNumber(value)}</p>
        </div>
        <div className={`flex h-11 w-11 items-center justify-center rounded-md ${toneClass}`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
      <p className="mt-4 text-sm leading-6 text-stone-500">{description}</p>
    </article>
  );
}

function MonthlyCertificatesChart({ points }: Readonly<{ points: MonthlyCertificatePoint[] }>) {
  const maxValue = Math.max(...points.map((point) => point.count), 0);
  const hasData = maxValue > 0;

  return (
    <section className="rounded-lg border border-stone-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold">Certificaciones por mes</h2>
          <p className="mt-1 text-sm text-stone-500">Actividad de emision durante los ultimos 12 meses.</p>
        </div>
        <BarChart3 className="h-5 w-5 text-emerald-800" />
      </div>

      {hasData ? (
        <div className="mt-8 flex h-72 items-end gap-3 border-b border-stone-200 pb-2">
          {points.map((point) => {
            const height = Math.max(8, Math.round((point.count / maxValue) * 220));
            return (
              <div key={point.month} className="flex min-w-0 flex-1 flex-col items-center gap-2">
                <div className="flex h-56 w-full items-end">
                  <div
                    className="w-full rounded-t-md bg-emerald-700 transition"
                    style={{ height }}
                    title={`${point.month}: ${point.count}`}
                  />
                </div>
                <span className="text-xs font-medium text-stone-500">{point.month}</span>
                <span className="text-xs text-stone-400">{point.count}</span>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="mt-8 rounded-md bg-stone-100 p-8 text-center text-sm text-stone-500">
          No hay datos suficientes para mostrar este grafico.
        </div>
      )}
    </section>
  );
}

function ProgressMetric({
  label,
  value,
  detail,
  tone,
}: Readonly<{
  label: string;
  value: number;
  detail: string;
  tone: "emerald" | "amber" | "red";
}>) {
  const barColor = {
    emerald: "bg-emerald-700",
    amber: "bg-amber-600",
    red: "bg-red-600",
  }[tone];
  const width = clampPercent(value);

  return (
    <div>
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm font-medium text-stone-700">{label}</p>
        <p className="text-sm font-semibold text-stone-950">{width}%</p>
      </div>
      <div className="mt-2 h-3 overflow-hidden rounded-full bg-stone-100">
        <div className={`h-full rounded-full ${barColor}`} style={{ width: `${width}%` }} />
      </div>
      <p className="mt-2 text-xs text-stone-500">{detail}</p>
    </div>
  );
}

export default async function AnalyticsPage() {
  const session = await auth();
  if (session?.user === undefined) {
    redirect("/login");
  }

  if (session.user.role !== "ADMIN" && session.user.role !== "DIRECTOR") {
    redirect("/dashboard?access=denied");
  }

  const analytics = await getAnalyticsSnapshot();

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-stone-950">Analitica organizacional</h1>
          <p className="mt-1 max-w-3xl text-sm leading-6 text-stone-600">
            Indicadores ejecutivos de certificacion, expedientes, integridad documental y auditoria de seguridad.
          </p>
        </div>
        <div className="rounded-md border border-stone-200 bg-white px-3 py-2 text-xs text-stone-500 shadow-sm">
          Actualizado {new Date(analytics.generatedAt).toLocaleString("es-MX")}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Expedientes Resguardados"
          value={analytics.kpis.secureFilesTotal}
          description="Archivos sensibles cifrados y almacenados en el resguardo privado."
          icon={FolderLock}
          tone="emerald"
        />
        <KpiCard
          label="Certificaciones Oficiales"
          value={analytics.kpis.certificatesTotal}
          description="Certificados emitidos con validacion publica y QR institucional."
          icon={Award}
          tone="blue"
        />
        <KpiCard
          label="Documentos Firmados"
          value={analytics.kpis.signedDocumentsTotal}
          description={`${formatNumber(analytics.kpis.pendingDocumentsTotal)} documentos siguen pendientes.`}
          icon={FileCheck2}
          tone="emerald"
        />
        <KpiCard
          label="Alertas de Seguridad"
          value={analytics.kpis.deniedAuditLogsTotal}
          description="Eventos de auditoria marcados como accesos denegados."
          icon={AlertTriangle}
          tone="red"
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_420px]">
        <MonthlyCertificatesChart points={analytics.monthlyCertificates} />

        <section className="rounded-lg border border-stone-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold">Cumplimiento y Auditoria</h2>
              <p className="mt-1 text-sm text-stone-500">Estado de integridad documental y seguridad operativa.</p>
            </div>
            <CheckCircle2 className="h-5 w-5 text-emerald-800" />
          </div>

          <div className="mt-6 space-y-6">
            <ProgressMetric
              label="Documentos completados"
              value={analytics.documentCompliance.completionRate}
              detail={`${formatNumber(analytics.documentCompliance.signed)} firmados de ${formatNumber(
                analytics.documentCompliance.total,
              )} documentos.`}
              tone="emerald"
            />
            <ProgressMetric
              label="Auditoria exitosa"
              value={analytics.auditStatus.successRate}
              detail={`${formatNumber(analytics.auditStatus.success)} eventos exitosos de ${formatNumber(
                analytics.auditStatus.total,
              )} registros.`}
              tone="emerald"
            />
            <ProgressMetric
              label="Accesos denegados"
              value={analytics.auditStatus.deniedRate}
              detail={`${formatNumber(analytics.auditStatus.denied)} eventos requieren revision administrativa.`}
              tone={analytics.auditStatus.denied > 0 ? "red" : "amber"}
            />
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3">
            <div className="rounded-md bg-stone-100 p-4">
              <p className="text-xs font-semibold uppercase text-stone-500">Pendientes</p>
              <p className="mt-2 text-2xl font-semibold">{formatNumber(analytics.documentCompliance.pending)}</p>
            </div>
            <div className="rounded-md bg-stone-100 p-4">
              <p className="text-xs font-semibold uppercase text-stone-500">Logs Totales</p>
              <p className="mt-2 text-2xl font-semibold">{formatNumber(analytics.auditStatus.total)}</p>
            </div>
          </div>
        </section>
      </div>
    </section>
  );
}
