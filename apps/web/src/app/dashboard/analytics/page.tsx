import { BarChart3 } from "lucide-react";
import Link from "next/link";
import { CertificateTimeChart, DonutChart, SimpleBarChart } from "@/components/analytics/analytics-charts";
import { recordAudit } from "@/lib/audit";
import { requirePagePermission } from "@/lib/auth";
import { getAnalyticsData, normalizePeriod, periodOptions } from "@/lib/analytics";

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>;
}) {
  const user = await requirePagePermission("VIEW_ANALYTICS");
  const params = await searchParams;
  const period = normalizePeriod(params.period);
  const analytics = await getAnalyticsData(period);
  await recordAudit({ actor: user, action: "ANALYTICS_READ", resourceType: "analytics", status: "SUCCESS", detail: `period=${period}` });

  return (
    <>
      <header className="page-header">
        <div>
          <p className="eyebrow">Analitica agregada</p>
          <h1 className="page-title">Indicadores operativos</h1>
          <p className="page-description">Metricas y graficas agregadas por periodo, sin exponer CURP, fecha de nacimiento, correo ni expediente.</p>
        </div>
        <BarChart3 color="var(--blue)" size={42} />
      </header>

      <section className="card" style={{ marginBottom: 18 }}>
        <h2 className="section-title">Periodo</h2>
        <div className="period-tabs">
          {periodOptions.map((option) => (
            <Link
              key={option.value}
              className={period === option.value ? "active" : ""}
              href={`/dashboard/analytics?period=${option.value}`}
            >
              {option.label}
            </Link>
          ))}
        </div>
      </section>

      <section className="grid grid-3">
        <div className="card metric-card"><p className="metric-label">Certificados</p><p className="metric-value">{analytics.kpis.certificates}</p></div>
        <div className="card metric-card"><p className="metric-label">Vigentes</p><p className="metric-value">{analytics.kpis.activeCertificates}</p></div>
        <div className="card metric-card"><p className="metric-label">Pendientes</p><p className="metric-value">{analytics.kpis.pendingCertificates}</p></div>
        <div className="card metric-card"><p className="metric-label">Vencidos</p><p className="metric-value">{analytics.kpis.expiredCertificates}</p></div>
        <div className="card metric-card"><p className="metric-label">Promedio</p><p className="metric-value">{analytics.kpis.averageGrade.toFixed(1)}</p></div>
      </section>

      <section className="grid grid-2" style={{ marginTop: 18 }}>
        <div className="card chart-card">
          <h2 className="section-title">Certificados por estado</h2>
          <DonutChart data={analytics.statusRows} />
        </div>
        <div className="card chart-card">
          <h2 className="section-title">Certificados por curso</h2>
          <SimpleBarChart data={analytics.courseRows} />
        </div>
        <div className="card chart-card wide">
          <h2 className="section-title">Certificados en el tiempo</h2>
          <CertificateTimeChart data={analytics.timeRows} />
        </div>
        <div className="card chart-card">
          <h2 className="section-title">Resultados</h2>
          <DonutChart data={analytics.resultRows} />
        </div>
        <div className="card chart-card">
          <h2 className="section-title">Calificaciones por rango</h2>
          <SimpleBarChart data={analytics.gradeRows} />
        </div>
      </section>
    </>
  );
}
