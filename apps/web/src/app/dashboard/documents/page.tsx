import { CheckCircle2, FilePlus2, XCircle } from "lucide-react";
import { createDocumentAction, rejectDocumentAction, signDocumentAction } from "@/app/actions/documents";
import { StatusPill } from "@/components/ui/status-pill";
import { requirePagePermission } from "@/lib/auth";
import { prisma } from "@/lib/db/prisma";
import { documentStatusLabel } from "@/lib/documents";
import { formatDateTime } from "@/lib/format";
import { truncateMiddle } from "@/lib/hash";
import { can } from "@/lib/rbac";

export default async function DocumentsPage() {
  const user = await requirePagePermission("VIEW_DOCUMENTS");
  const documents = await prisma.document.findMany({ orderBy: { updatedAt: "desc" }, take: 80 });
  const canCreate = can(user.role, "CREATE_DOCUMENT");
  const canSign = can(user.role, "SIGN_DOCUMENT");

  return (
    <>
      <header className="page-header">
        <div>
          <p className="eyebrow">Documentos y firmas</p>
          <h1 className="page-title">Firma criptografica institucional</h1>
          <p className="page-description">STAFF y ADMIN crean documentos; solo ADMIN firma o rechaza documentos pendientes.</p>
        </div>
      </header>

      {canCreate ? (
        <section className="card" style={{ marginBottom: 18 }}>
          <h2 className="section-title">Crear documento</h2>
          <form action={createDocumentAction} className="form-grid">
            <div className="grid grid-2">
              <div className="field">
                <label htmlFor="title">Titulo</label>
                <input id="title" name="title" required />
              </div>
              <div className="field">
                <label htmlFor="status">Estado inicial</label>
                <select id="status" name="status" defaultValue="PENDING_SIGNATURE">
                  <option value="PENDING_SIGNATURE">Enviar a firma</option>
                  <option value="DRAFT">Borrador</option>
                </select>
              </div>
            </div>
            <div className="field">
              <label htmlFor="content">Contenido institucional</label>
              <textarea id="content" name="content" required />
            </div>
            <button className="button" type="submit"><FilePlus2 size={17} /> Crear documento</button>
          </form>
        </section>
      ) : null}

      <section className="card">
        <h2 className="section-title">Documentos registrados</h2>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Documento</th>
                <th>Estado</th>
                <th>Actualizado</th>
                <th>Huella</th>
                <th>Evidencia</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {documents.map((document) => (
                <tr key={document.id}>
                  <td>
                    <strong>{document.title}</strong>
                    <p className="page-description" style={{ margin: "4px 0 0" }}>{document.content.slice(0, 110)}{document.content.length > 110 ? "..." : ""}</p>
                  </td>
                  <td><StatusPill value={document.status}>{documentStatusLabel(document.status)}</StatusPill></td>
                  <td>{formatDateTime(document.updatedAt)}</td>
                  <td className="hash">{truncateMiddle(document.contentHash)}</td>
                  <td className="hash">{document.signature ? truncateMiddle(document.signature.replace(/\s+/g, ""), 12, 10) : "Sin firma"}</td>
                  <td>
                    {canSign && document.status === "PENDING_SIGNATURE" ? (
                      <div className="button-row">
                        <form action={signDocumentAction}>
                          <input type="hidden" name="documentId" value={document.id} />
                          <button className="button" type="submit"><CheckCircle2 size={15} /> Firmar</button>
                        </form>
                        <form action={rejectDocumentAction} className="button-row">
                          <input type="hidden" name="documentId" value={document.id} />
                          <input name="reason" aria-label="Motivo de rechazo" placeholder="Motivo" style={{ maxWidth: 160 }} />
                          <button className="danger-button" type="submit"><XCircle size={15} /> Rechazar</button>
                        </form>
                      </div>
                    ) : (
                      <span className="page-description">Sin acciones</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
