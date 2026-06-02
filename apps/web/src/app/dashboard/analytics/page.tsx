import { BarChart3 } from "lucide-react";
import { CertificateTimeChart, CourseResultChart, DonutChart, SimpleBarChart } from "@/components/analytics/analytics-charts";
import { recordAudit } from "@/lib/audit";
import { requirePagePermission } from "@/lib/auth";
import { getAnalyticsData, normalizeFlexiblePeriod, periodLabel, periodUnitOptions } from "@/lib/analytics";

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ amount?: string; unit?: string; period?: string }>;
}) {
  const user = await requirePagePermission("VIEW_ANALYTICS");
  const params = await searchParams;
  const period = normalizeFlexiblePeriod(params);
  const analytics = await getAnalyticsData(period);
  await recordAudit({ actor: user, action: "ANALYTICS_READ", resourceType: "analytics", status: "SUCCESS", detail: periodLabel(period) });

  return (
    <>
      <header className="page-header">
        <div>
          <p className="eyebrow">Analítica agregada</p>
          <h1 className="page-title">Indicadores operativos</h1>
          <p className="page-description">Métricas y gráficas agregadas por periodo.</p>
        </div>
        <BarChart3 color="var(--blue)" size={42} />
      </header>

      <section className="card" style={{ marginBottom: 18 }}>
        <h2 className="section-title">Periodo</h2>
        <form action="/dashboard/analytics" className="period-filter">
          <span className="period-prefix">Últimos</span>
          <div className="field compact-field">
            <label htmlFor="amount">Cantidad</label>
            <input id="amount" name="amount" type="number" min="1" step="1" defaultValue={period.amount} required />
          </div>
          <div className="field compact-field">
            <label htmlFor="unit">Unidad</label>
            <select id="unit" name="unit" defaultValue={period.unit}>
              {periodUnitOptions.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </div>
          <button className="button" type="submit">Aplicar</button>
          <span className="selection-count">{periodLabel(period)}</span>
        </form>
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
        <div className="card chart-card">
          <h2 className="section-title">Cursos con más certificados</h2>
          <ol className="ranking-list">
            {analytics.courseRankingRows.map((row) => (
              <li key={row.name}>
                <span>{row.name}</span>
                <strong>{row.value} certificados</strong>
              </li>
            ))}
          </ol>
          {analytics.courseRankingRows.length === 0 ? <p className="page-description">Sin datos para el periodo seleccionado.</p> : null}
        </div>
        <div className="card chart-card wide">
          <h2 className="section-title">Resultado por curso</h2>
          <CourseResultChart data={analytics.courseResultRows} />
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
