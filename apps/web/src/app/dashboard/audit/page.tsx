import { AuditTimeChart, DonutChart, SimpleBarChart } from "@/components/analytics/analytics-charts";
import { StatusPill } from "@/components/ui/status-pill";
import { recordAudit } from "@/lib/audit";
import { getAuditAnalyticsData, normalizeFlexiblePeriod, periodLabel, periodUnitOptions } from "@/lib/analytics";
import { requirePagePermission } from "@/lib/auth";
import { formatAuditAction, formatAuditStatus, formatDateTime, formatResourceType, formatRole } from "@/lib/format";

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{ amount?: string; unit?: string; period?: string; status?: string; action?: string; resourceType?: string }>;
}) {
  const user = await requirePagePermission("VIEW_AUDIT");
  const params = await searchParams;
  const period = normalizeFlexiblePeriod(params);
  await recordAudit({ actor: user, action: "AUDIT_READ", resourceType: "audit", status: "SUCCESS", detail: periodLabel(period) });
  const analytics = await getAuditAnalyticsData(period, {
    status: params.status,
    action: params.action,
    resourceType: params.resourceType,
  });

  return (
    <>
      <header className="page-header">
        <div>
          <p className="eyebrow">Auditoría</p>
          <h1 className="page-title">Eventos sensibles</h1>
          <p className="page-description">Consulta operaciones relevantes, accesos y cambios administrativos.</p>
        </div>
      </header>

      <section className="card" style={{ marginBottom: 18 }}>
        <h2 className="section-title">Periodo</h2>
        <form action="/dashboard/audit" className="period-filter">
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

      <section className="grid grid-2">
        <div className="card chart-card">
          <h2 className="section-title">Proporción por estado</h2>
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
            <input type="hidden" name="amount" value={period.amount} />
            <input type="hidden" name="unit" value={period.unit} />
            <div className="field">
              <label htmlFor="auditStatus">Estado</label>
              <select id="auditStatus" name="status" defaultValue={params.status ?? ""}>
                <option value="">Todos</option>
                <option value="SUCCESS">Exitoso</option>
                <option value="DENIED">Denegado</option>
                <option value="ERROR">Error</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="auditAction">Acción</label>
              <select id="auditAction" name="action" defaultValue={params.action ?? ""}>
                <option value="">Todas</option>
                {analytics.actions.map((action) => (
                  <option key={action} value={action}>{formatAuditAction(action)}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="auditResource">Recurso</label>
              <select id="auditResource" name="resourceType" defaultValue={params.resourceType ?? ""}>
                <option value="">Todos</option>
                {analytics.resources.map((resource) => (
                  <option key={resource} value={resource}>{formatResourceType(resource)}</option>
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
                  <th>Acción</th>
                  <th>Recurso</th>
                  <th>Estado</th>
                  <th>Detalle</th>
                </tr>
              </thead>
              <tbody>
                {analytics.logs.map((log) => (
                  <tr key={log.id}>
                    <td>{formatDateTime(log.timestamp)}</td>
                    <td>{log.userName ?? "Sin sesión"}<br /><span className="page-description">{formatRole(log.userRole)}</span></td>
                    <td>{formatAuditAction(log.action)}</td>
                    <td>{formatResourceType(log.resourceType)}<br /><span className="hash">{log.resourceId ?? "-"}</span></td>
                    <td><StatusPill value={log.status}>{formatAuditStatus(log.status)}</StatusPill></td>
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
