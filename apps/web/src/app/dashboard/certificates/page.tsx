import { Download, ExternalLink, Plus, Upload } from "lucide-react";
import Link from "next/link";
import { issueBatchCertificatesAction, issueCertificateAction } from "@/app/actions/certificates";
import { StatusPill } from "@/components/ui/status-pill";
import { requirePagePermission } from "@/lib/auth";
import { certificateStatus, certificateStatusLabel } from "@/lib/certificates";
import { prisma } from "@/lib/db/prisma";
import { formatDate } from "@/lib/format";
import { can } from "@/lib/rbac";
import { truncateMiddle } from "@/lib/hash";

export default async function CertificatesPage({
  searchParams,
}: {
  searchParams: Promise<{ created?: string; batch?: string }>;
}) {
  const user = await requirePagePermission("VIEW_CERTIFICATES");
  const params = await searchParams;
  const certificates = await prisma.certificate.findMany({ orderBy: { createdAt: "desc" }, take: 80 });
  const canIssue = can(user.role, "ISSUE_CERTIFICATE");

  return (
    <>
      <header className="page-header">
        <div>
          <p className="eyebrow">Certificados digitales</p>
          <h1 className="page-title">Emision y consulta</h1>
          <p className="page-description">Los certificados se firman automaticamente con la llave GPG institucional y se verifican publicamente por ID.</p>
        </div>
      </header>

      {params.created ? <div className="notice">Certificado emitido: {params.created}</div> : null}
      {params.batch ? <div className="notice">Emision en lote completada: {params.batch} certificados.</div> : null}

      {canIssue ? (
        <section className="grid grid-2" style={{ marginBottom: 18 }}>
          <div className="card">
            <h2 className="section-title">Emision individual</h2>
            <form action={issueCertificateAction} className="form-grid">
              <div className="field">
                <label htmlFor="studentName">Nombre de la persona</label>
                <input id="studentName" name="studentName" required />
              </div>
              <div className="field">
                <label htmlFor="course">Curso o programa</label>
                <input id="course" name="course" required />
              </div>
              <div className="grid grid-2">
                <div className="field">
                  <label htmlFor="issueDate">Fecha de emision</label>
                  <input id="issueDate" name="issueDate" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} />
                </div>
                <div className="field">
                  <label htmlFor="expiresAt">Vencimiento opcional</label>
                  <input id="expiresAt" name="expiresAt" type="date" />
                </div>
              </div>
              <div className="field">
                <label htmlFor="observations">Observaciones opcionales</label>
                <textarea id="observations" name="observations" />
              </div>
              <button className="button" type="submit"><Plus size={17} /> Emitir certificado</button>
            </form>
          </div>

          <div className="card">
            <h2 className="section-title">Emision en lote</h2>
            <form action={issueBatchCertificatesAction} className="form-grid">
              <div className="field">
                <label htmlFor="batchCourse">Curso o programa</label>
                <input id="batchCourse" name="course" required />
              </div>
              <div className="grid grid-2">
                <div className="field">
                  <label htmlFor="batchIssueDate">Fecha de emision</label>
                  <input id="batchIssueDate" name="issueDate" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} />
                </div>
                <div className="field">
                  <label htmlFor="batchExpiresAt">Vencimiento opcional</label>
                  <input id="batchExpiresAt" name="expiresAt" type="date" />
                </div>
              </div>
              <div className="field">
                <label htmlFor="names">Estudiantes, un nombre por linea</label>
                <textarea id="names" name="names" required placeholder={"Ana Lopez\nCarlos Ramirez\nMaria Torres"} />
              </div>
              <button className="secondary-button" type="submit"><Upload size={17} /> Emitir lote</button>
            </form>
          </div>
        </section>
      ) : null}

      <section className="card">
        <h2 className="section-title">Certificados registrados</h2>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Persona</th>
                <th>Curso</th>
                <th>Estado</th>
                <th>Fechas</th>
                <th>Huella</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {certificates.map((certificate) => {
                const status = certificateStatus(certificate);
                return (
                  <tr key={certificate.id}>
                    <td className="hash">{certificate.id}</td>
                    <td>{certificate.studentName}</td>
                    <td>{certificate.course}</td>
                    <td><StatusPill value={status}>{certificateStatusLabel(status)}</StatusPill></td>
                    <td>{formatDate(certificate.issueDate)}<br />{certificate.expiresAt ? `Vence ${formatDate(certificate.expiresAt)}` : "Sin vencimiento"}</td>
                    <td className="hash">{truncateMiddle(certificate.contentHash)}</td>
                    <td>
                      <div className="button-row">
                        <Link className="button" href={`/api/certificates/${certificate.id}/pdf`}><Download size={15} /> PDF</Link>
                        <Link className="secondary-button" href={`/verify/${certificate.id}`}><ExternalLink size={15} /> Verificar</Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
