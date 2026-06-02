import { Activity, AlertTriangle, FileArchive, PenLine, Stamp } from "lucide-react";
import { StatusPill } from "@/components/ui/status-pill";
import { getDashboardMetrics, getRecentActivity } from "@/lib/analytics";
import { requirePagePermission } from "@/lib/auth";
import { formatAuditAction, formatAuditStatus, formatDateTime } from "@/lib/format";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ denied?: string }>;
}) {
  await requirePagePermission("VIEW_SUMMARY");
  const params = await searchParams;
  const [metrics, activity] = await Promise.all([getDashboardMetrics(), getRecentActivity(8)]);

  return (
    <>
      <header className="page-header">
        <div>
          <p className="eyebrow">Resumen operativo</p>
          <h1 className="page-title">Panel interno</h1>
          <p className="page-description">Vista rápida de certificados, expedientes seguros y eventos relevantes.</p>
        </div>
      </header>

      {params.denied ? (
        <div className="notice" style={{ borderColor: "#fecdd3", background: "#fff1f2", color: "#be123c" }}>
          La acción solicitada no está disponible para tu rol.
        </div>
      ) : null}

      <section className="grid grid-3">
        <div className="card metric-card">
          <Stamp color="var(--purple-dark)" />
          <div>
            <p className="metric-label">Certificados emitidos</p>
            <p className="metric-value">{metrics.certificates}</p>
          </div>
        </div>
        <div className="card metric-card">
          <FileArchive color="var(--blue)" />
          <div>
            <p className="metric-label">Expedientes cifrados</p>
            <p className="metric-value">{metrics.secureFiles}</p>
          </div>
        </div>
        <div className="card metric-card">
          <PenLine color="var(--pink)" />
          <div>
            <p className="metric-label">Certificados pendientes</p>
            <p className="metric-value">{metrics.pendingCertificates}</p>
          </div>
        </div>
      </section>

      <section className="grid grid-2" style={{ marginTop: 18 }}>
        <div className="card">
          <h2 className="section-title">Estado general</h2>
          <div className="grid">
            <p><strong>{metrics.activeCertificates}</strong> certificados vigentes</p>
            <p><strong>{metrics.expiredCertificates}</strong> certificados vencidos</p>
            <p><strong>{metrics.pendingCertificates}</strong> certificados pendientes de firma</p>
            <p><strong>{metrics.secureFiles}</strong> expedientes cifrados activos</p>
          </div>
        </div>

        <div className="card">
          <h2 className="section-title">Auditoría reciente</h2>
          <div className="grid">
            {activity.length === 0 ? <p className="page-description">Aún no hay actividad registrada.</p> : null}
            {activity.map((event) => (
              <div key={event.id} className="button-row" style={{ justifyContent: "space-between", borderBottom: "1px solid var(--line)", paddingBottom: 10 }}>
                <div>
                  <p style={{ margin: 0, fontWeight: 800 }}>{formatAuditAction(event.action)}</p>
                  <p className="page-description" style={{ margin: 0 }}>{formatDateTime(event.timestamp)}</p>
                </div>
                <StatusPill value={event.status}>{formatAuditStatus(event.status)}</StatusPill>
              </div>
            ))}
          </div>
        </div>
      </section>

      {metrics.auditDenied > 0 ? (
        <div className="notice" style={{ marginTop: 18 }}>
          <AlertTriangle size={16} /> Se han registrado {metrics.auditDenied} eventos denegados. Pueden revisarse en Auditoría.
        </div>
      ) : (
        <div className="notice" style={{ marginTop: 18 }}>
          <Activity size={16} /> Operación sin denegaciones registradas en la auditoría demo.
        </div>
      )}
    </>
  );
}
