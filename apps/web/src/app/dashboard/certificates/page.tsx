import { Ban, Download, ExternalLink, PenLine, Plus, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import {
  deleteCertificateAction,
  issueBatchCertificatesAction,
  issueCertificateAction,
  revokeCertificateAction,
  signCertificatesAction,
} from "@/app/actions/certificates";
import { StatusPill } from "@/components/ui/status-pill";
import { requirePagePermission } from "@/lib/auth";
import { certificateStatus, certificateStatusLabel } from "@/lib/certificates";
import { prisma } from "@/lib/db/prisma";
import { formatDate, formatDateTime } from "@/lib/format";
import { truncateMiddle } from "@/lib/hash";
import { can } from "@/lib/rbac";

function userLabel(users: Map<string, string>, userId: string | null | undefined): string {
  if (!userId) return "Pendiente";
  return users.get(userId) ?? userId;
}

export default async function CertificatesPage({
  searchParams,
}: {
  searchParams: Promise<{
    created?: string;
    status?: string;
    batch?: string;
    signed?: string;
    failed?: string;
    revoked?: string;
    deleted?: string;
  }>;
}) {
  const user = await requirePagePermission("VIEW_CERTIFICATES");
  const params = await searchParams;
  const certificates = await prisma.certificate.findMany({
    where: { deletedAt: null },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  const userIds = [
    ...new Set(
      certificates.flatMap((certificate) => [
        certificate.createdByUserId ?? certificate.issuedByUserId,
        certificate.signedByUserId,
        certificate.revokedByUserId,
      ]).filter(Boolean) as string[],
    ),
  ];
  const users = await prisma.user.findMany({
    where: { id: { in: userIds } },
    select: { id: true, name: true },
  });
  const usersById = new Map(users.map((entry) => [entry.id, entry.name]));
  const pendingCertificates = certificates.filter((certificate) => certificateStatus(certificate) === "PENDING_SIGNATURE");
  const canIssue = can(user.role, "ISSUE_CERTIFICATE");
  const canSign = can(user.role, "SIGN_CERTIFICATE");
  const canRevoke = can(user.role, "REVOKE_CERTIFICATE");
  const canDelete = can(user.role, "DELETE_CERTIFICATE");
  const issueButtonText = user.role === "ADMIN" ? "Emitir y firmar" : "Crear pendiente";
  const batchButtonText = user.role === "ADMIN" ? "Emitir y firmar lote" : "Crear lote pendiente";

  return (
    <>
      <header className="page-header">
        <div>
          <p className="eyebrow">Certificados digitales</p>
          <h1 className="page-title">Emision, firma y consulta</h1>
          <p className="page-description">
            ADMIN crea certificados ya firmados o firma pendientes. STAFF crea certificados que quedan pendientes de firma institucional.
          </p>
        </div>
      </header>

      {params.created ? (
        <div className="notice">
          Certificado {params.status === "PENDING_SIGNATURE" ? "creado pendiente de firma" : "emitido y firmado"}: {params.created}
        </div>
      ) : null}
      {params.batch ? <div className="notice">Lote procesado: {params.batch} certificados.</div> : null}
      {params.signed ? <div className="notice">Firma masiva completada. Firmados: {params.signed}. Fallidos: {params.failed ?? "0"}.</div> : null}
      {params.revoked ? <div className="notice">Certificado revocado correctamente.</div> : null}
      {params.deleted ? <div className="notice">Certificado eliminado de los listados activos.</div> : null}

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
              <button className="button" type="submit"><Plus size={17} /> {issueButtonText}</button>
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
              <button className="secondary-button" type="submit"><Upload size={17} /> {batchButtonText}</button>
            </form>
          </div>
        </section>
      ) : null}

      {canSign && pendingCertificates.length > 0 ? (
        <section className="card" style={{ marginBottom: 18 }}>
          <div className="page-header" style={{ marginBottom: 12 }}>
            <div>
              <h2 className="section-title">Pendientes de firma institucional</h2>
              <p className="page-description">Selecciona uno o varios certificados creados por STAFF y firmalos con la llave GPG institucional.</p>
            </div>
          </div>
          <form action={signCertificatesAction} className="form-grid">
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Seleccion</th>
                    <th>Persona</th>
                    <th>Curso</th>
                    <th>Creado por</th>
                    <th>Fecha</th>
                  </tr>
                </thead>
                <tbody>
                  {pendingCertificates.map((certificate) => (
                    <tr key={certificate.id}>
                      <td><input type="checkbox" name="certificateIds" value={certificate.id} aria-label={`Firmar ${certificate.id}`} /></td>
                      <td>{certificate.studentName}<br /><span className="hash">{certificate.id}</span></td>
                      <td>{certificate.course}</td>
                      <td>{userLabel(usersById, certificate.createdByUserId ?? certificate.issuedByUserId)}</td>
                      <td>{formatDate(certificate.issueDate)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button className="button" type="submit"><PenLine size={17} /> Firmar seleccionados</button>
          </form>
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
                <th>Creado / firma</th>
                <th>Huella</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {certificates.map((certificate) => {
                const status = certificateStatus(certificate);
                const canDownloadPdf = status === "VALID" || status === "EXPIRED";
                const canRevokeCertificate = canRevoke && (status === "VALID" || status === "EXPIRED");
                const canDeleteCertificate = canDelete && (status === "REVOKED" || status === "PENDING_SIGNATURE");
                return (
                  <tr key={certificate.id}>
                    <td className="hash">{certificate.id}</td>
                    <td>{certificate.studentName}</td>
                    <td>{certificate.course}</td>
                    <td><StatusPill value={status}>{certificateStatusLabel(status)}</StatusPill></td>
                    <td>{formatDate(certificate.issueDate)}<br />{certificate.expiresAt ? `Vence ${formatDate(certificate.expiresAt)}` : "Sin vencimiento"}</td>
                    <td>
                      <strong>Creado:</strong> {userLabel(usersById, certificate.createdByUserId ?? certificate.issuedByUserId)}
                      <br />
                      <strong>Firmado:</strong> {userLabel(usersById, certificate.signedByUserId)}
                      <br />
                      <span className="page-description" style={{ margin: 0 }}>
                        {certificate.signedAt ? formatDateTime(certificate.signedAt) : "Pendiente"}
                      </span>
                    </td>
                    <td className="hash">{truncateMiddle(certificate.contentHash)}</td>
                    <td>
                      <div className="button-row">
                        {canDownloadPdf ? <Link className="button" href={`/api/certificates/${certificate.id}/pdf`}><Download size={15} /> PDF</Link> : null}
                        <Link className="secondary-button" href={`/verify/${certificate.id}`}><ExternalLink size={15} /> Verificar</Link>
                        {canSign && status === "PENDING_SIGNATURE" ? (
                          <form action={signCertificatesAction}>
                            <input type="hidden" name="certificateIds" value={certificate.id} />
                            <button className="button" type="submit"><PenLine size={15} /> Firmar</button>
                          </form>
                        ) : null}
                      </div>

                      {canRevokeCertificate ? (
                        <details style={{ marginTop: 10 }}>
                          <summary>Revocar</summary>
                          <form action={revokeCertificateAction} className="form-grid" style={{ marginTop: 10 }}>
                            <input type="hidden" name="certificateId" value={certificate.id} />
                            <div className="field">
                              <label htmlFor={`reason-${certificate.id}`}>Motivo de revocacion</label>
                              <input id={`reason-${certificate.id}`} name="revocationReason" required />
                            </div>
                            <button className="danger-button" type="submit"><Ban size={15} /> Revocar certificado</button>
                          </form>
                        </details>
                      ) : null}

                      {canDeleteCertificate ? (
                        <details style={{ marginTop: 10 }}>
                          <summary>Eliminar</summary>
                          <form action={deleteCertificateAction} className="form-grid" style={{ marginTop: 10 }}>
                            <input type="hidden" name="certificateId" value={certificate.id} />
                            <label className="button-row" style={{ justifyContent: "flex-start" }}>
                              <input type="checkbox" name="confirmDelete" required /> Confirmo eliminarlo de listados activos.
                            </label>
                            <button className="danger-button" type="submit"><Trash2 size={15} /> Eliminar certificado</button>
                          </form>
                        </details>
                      ) : null}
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
