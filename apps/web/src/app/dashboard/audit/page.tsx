import { StatusPill } from "@/components/ui/status-pill";
import { recordAudit } from "@/lib/audit";
import { requirePagePermission } from "@/lib/auth";
import { prisma } from "@/lib/db/prisma";
import { formatDateTime } from "@/lib/format";

export default async function AuditPage() {
  const user = await requirePagePermission("VIEW_AUDIT");
  await recordAudit({ actor: user, action: "AUDIT_READ", resourceType: "audit", status: "SUCCESS" });
  const logs = await prisma.auditLog.findMany({ orderBy: { timestamp: "desc" }, take: 120 });

  return (
    <>
      <header className="page-header">
        <div>
          <p className="eyebrow">Auditoria</p>
          <h1 className="page-title">Eventos sensibles</h1>
          <p className="page-description">Solo ADMIN puede consultar operaciones exitosas, denegadas y accesos a contenido sensible.</p>
        </div>
      </header>

      <section className="card">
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
              {logs.map((log) => (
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
      </section>
    </>
  );
}
