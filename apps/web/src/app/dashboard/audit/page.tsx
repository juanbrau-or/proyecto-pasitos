import { AuditTimeChart, DonutChart, SimpleBarChart } from "@/components/analytics/analytics-charts";
import { StatusPill } from "@/components/ui/status-pill";
import { recordAudit } from "@/lib/audit";
import { getAuditAnalyticsData, normalizePeriod, periodOptions } from "@/lib/analytics";
import { requirePagePermission } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import Link from "next/link";

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string; status?: string; action?: string; resourceType?: string }>;
}) {
  const user = await requirePagePermission("VIEW_AUDIT");
  const params = await searchParams;
  const period = normalizePeriod(params.period);
  await recordAudit({ actor: user, action: "AUDIT_READ", resourceType: "audit", status: "SUCCESS", detail: `period=${period}` });
  const analytics = await getAuditAnalyticsData(period, {
    status: params.status,
    action: params.action,
    resourceType: params.resourceType,
  });

  return (
    <>
      <header className="page-header">
        <div>
          <p className="eyebrow">Auditoria</p>
          <h1 className="page-title">Eventos sensibles</h1>
          <p className="page-description">Solo ADMIN puede consultar operaciones exitosas, denegadas, errores y accesos a contenido sensible.</p>
        </div>
      </header>

      <section className="card" style={{ marginBottom: 18 }}>
        <h2 className="section-title">Periodo</h2>
        <div className="period-tabs">
          {periodOptions.map((option) => (
            <Link
              key={option.value}
              className={period === option.value ? "active" : ""}
              href={`/dashboard/audit?period=${option.value}`}
            >
              {option.label}
            </Link>
          ))}
        </div>
      </section>

      <section className="grid grid-2">
        <div className="card chart-card">
          <h2 className="section-title">Proporcion por estado</h2>
          <DonutChart data={analytics.statusRows} />
        </div>
        <div className="card chart-card">
          <h2 className="section-title">Acciones a lo largo del tiempo</h2>
          <AuditTimeChart data={analytics.timeRows} />
        </div>
        <div className="card chart-card">
          <h2 className="section-title">Acciones por tipo</h2>
          <SimpleBarChart data={analytics.actionRows} />
        </div>
        <div className="card chart-card">
          <h2 className="section-title">Recursos afectados</h2>
          <SimpleBarChart data={analytics.resourceRows} />
        </div>
      </section>

      <section className="card" style={{ marginTop: 18 }}>
        <details>
          <summary className="section-title" style={{ cursor: "pointer" }}>Ver detalle de eventos</summary>
          <form action="/dashboard/audit" className="grid grid-3" style={{ margin: "18px 0" }}>
            <input type="hidden" name="period" value={period} />
            <div className="field">
              <label htmlFor="auditStatus">Estado</label>
              <select id="auditStatus" name="status" defaultValue={params.status ?? ""}>
                <option value="">Todos</option>
                <option value="SUCCESS">SUCCESS</option>
                <option value="DENIED">DENIED</option>
                <option value="ERROR">ERROR</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="auditAction">Accion</label>
              <select id="auditAction" name="action" defaultValue={params.action ?? ""}>
                <option value="">Todas</option>
                {analytics.actions.map((action) => (
                  <option key={action} value={action}>{action}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="auditResource">Recurso</label>
              <select id="auditResource" name="resourceType" defaultValue={params.resourceType ?? ""}>
                <option value="">Todos</option>
                {analytics.resources.map((resource) => (
                  <option key={resource} value={resource}>{resource}</option>
                ))}
              </select>
            </div>
            <button className="button" type="submit">Aplicar filtros</button>
          </form>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Usuario</th>
                  <th>Accion</th>
                  <th>Recurso</th>
                  <th>Estado</th>
                  <th>Detalle</th>
                </tr>
              </thead>
              <tbody>
                {analytics.logs.map((log) => (
                  <tr key={log.id}>
                    <td>{formatDateTime(log.timestamp)}</td>
                    <td>{log.userName ?? "Sin sesion"}<br /><span className="page-description">{log.userRole ?? "PUBLICO"}</span></td>
                    <td>{log.action}</td>
                    <td>{log.resourceType}<br /><span className="hash">{log.resourceId ?? "-"}</span></td>
                    <td><StatusPill value={log.status}>{log.status}</StatusPill></td>
                    <td>{log.detail ?? "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </section>
    </>
  );
}
