import { BarChart3 } from "lucide-react";
import { getDashboardMetrics, getRecentActivity } from "@/lib/analytics";
import { recordAudit } from "@/lib/audit";
import { requirePagePermission } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";

export default async function AnalyticsPage() {
  const user = await requirePagePermission("VIEW_ANALYTICS");
  const [metrics, activity] = await Promise.all([getDashboardMetrics(), getRecentActivity(12)]);
  await recordAudit({ actor: user, action: "ANALYTICS_READ", resourceType: "analytics", status: "SUCCESS" });

  return (
    <>
      <header className="page-header">
        <div>
          <p className="eyebrow">Analitica agregada</p>
          <h1 className="page-title">Indicadores operativos</h1>
          <p className="page-description">Metricas agregadas sin usar analitica como canal alterno para exponer datos personales.</p>
        </div>
        <BarChart3 color="var(--blue)" size={42} />
      </header>

      <section className="grid grid-3">
        <div className="card metric-card"><p className="metric-label">Certificados vigentes</p><p className="metric-value">{metrics.activeCertificates}</p></div>
        <div className="card metric-card"><p className="metric-label">Certificados vencidos</p><p className="metric-value">{metrics.expiredCertificates}</p></div>
        <div className="card metric-card"><p className="metric-label">Expedientes cifrados</p><p className="metric-value">{metrics.secureFiles}</p></div>
        <div className="card metric-card"><p className="metric-label">Documentos totales</p><p className="metric-value">{metrics.documents}</p></div>
        <div className="card metric-card"><p className="metric-label">Firmados</p><p className="metric-value">{metrics.signedDocuments}</p></div>
        <div className="card metric-card"><p className="metric-label">Rechazados</p><p className="metric-value">{metrics.rejectedDocuments}</p></div>
      </section>

      <section className="grid grid-2" style={{ marginTop: 18 }}>
        <div className="card">
          <h2 className="section-title">Auditoria agregada</h2>
          <p><strong>{metrics.auditSuccess}</strong> eventos exitosos</p>
          <p><strong>{metrics.auditDenied}</strong> eventos denegados</p>
        </div>
        <div className="card">
          <h2 className="section-title">Actividad reciente</h2>
          {activity.map((event) => (
            <p key={event.id} style={{ borderBottom: "1px solid var(--line)", paddingBottom: 8 }}>
              <strong>{event.action}</strong><br />
              <span className="page-description">{formatDateTime(event.timestamp)} - {event.status}</span>
            </p>
          ))}
        </div>
      </section>
    </>
  );
}
