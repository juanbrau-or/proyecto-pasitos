import type { Prisma } from "@prisma/client";
import { Ban, Download, ExternalLink, Eye, PenLine, Plus, Search, Trash2 } from "lucide-react";
import Link from "next/link";
import {
  deleteCertificateAction,
  issueBatchCertificatesAction,
  issueCertificateAction,
  rejectCertificateAction,
  revokeCertificateAction,
  signCertificatesAction,
} from "@/app/actions/certificates";
import { BatchCertificateForm } from "@/components/certificates/batch-certificate-form";
import { PendingCertificatesPanel } from "@/components/certificates/pending-certificates-panel";
import { StatusPill } from "@/components/ui/status-pill";
import { requirePagePermission } from "@/lib/auth";
import { formatGrade, resultLabel } from "@/lib/certificate-batch";
import { certificateStatus, certificateStatusLabel } from "@/lib/certificates";
import { prisma } from "@/lib/db/prisma";
import { formatDate, formatDateTime } from "@/lib/format";
import { truncateMiddle } from "@/lib/hash";
import { can } from "@/lib/rbac";

function userLabel(users: Map<string, string>, userId: string | null | undefined): string {
  if (!userId) return "Pendiente";
  return users.get(userId) ?? userId;
}

function parseSignErrors(value: string | undefined): Array<{ certificateId: string; message: string }> {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((entry) => {
        if (!entry || typeof entry !== "object") return null;
        const certificateId = "certificateId" in entry ? String(entry.certificateId) : "";
        const message = "message" in entry ? String(entry.message) : "";
        return certificateId && message ? { certificateId, message } : null;
      })
      .filter((entry): entry is { certificateId: string; message: string } => Boolean(entry));
  } catch {
    return [];
  }
}

function normalizeSearch(value: string | undefined): string {
  return String(value ?? "").trim();
}

function searchKey(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function parsePositiveInteger(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function normalizePerPage(value: string | undefined): number {
  const allowed = [5, 10, 20, 50];
  const parsed = parsePositiveInteger(value, 10);
  return allowed.includes(parsed) ? parsed : 10;
}

function certificateSearchWhere(query: string, includeSensitiveFields: boolean): Prisma.CertificateWhereInput {
  const cleanQuery = normalizeSearch(query);
  if (!cleanQuery) return {};

  const key = searchKey(cleanQuery);
  const now = new Date();
  const or: Prisma.CertificateWhereInput[] = [
    { id: { contains: cleanQuery } },
    { studentName: { contains: cleanQuery } },
    { firstName: { contains: cleanQuery } },
    { lastName: { contains: cleanQuery } },
    { course: { contains: cleanQuery } },
    { result: { contains: cleanQuery.toUpperCase().replace(/\s+/g, "_") } },
  ];

  if (includeSensitiveFields) {
    or.push({ curp: { contains: cleanQuery.toUpperCase() } }, { email: { contains: cleanQuery.toLowerCase() } });
  }

  if (key.includes("pendiente") || key.includes("firma")) or.push({ status: "PENDING_SIGNATURE" });
  if (key.includes("rechaz")) or.push({ status: "REJECTED" }, { rejectedAt: { not: null } });
  if (key.includes("revoc")) or.push({ status: "REVOKED" }, { revokedAt: { not: null } });
  if (key.includes("vencid") || key.includes("expir")) or.push({ status: "SIGNED", expiresAt: { lt: now } });
  if (key.includes("vigente") || key.includes("valido") || key.includes("válido") || key === "firmado") {
    or.push({
      status: "SIGNED",
      revokedAt: null,
      rejectedAt: null,
      OR: [{ expiresAt: null }, { expiresAt: { gte: now } }],
    });
  }
  if (key.includes("no acredit")) or.push({ result: "NO_ACREDITADO" });
  if (key.includes("acredit") && !key.includes("no acredit")) or.push({ result: "ACREDITADO" });
  if (key.includes("pendiente")) or.push({ result: "PENDIENTE" });

  return { OR: or };
}

function pageHref(params: { q: string; page: number; perPage: number }): string {
  const query = new URLSearchParams();
  if (params.q) query.set("q", params.q);
  query.set("page", String(params.page));
  query.set("perPage", String(params.perPage));
  return `/dashboard/certificates?${query.toString()}`;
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
    signErrors?: string;
    revoked?: string;
    rejected?: string;
    deleted?: string;
    duplicate?: string;
    q?: string;
    page?: string;
    perPage?: string;
  }>;
}) {
  const user = await requirePagePermission("VIEW_CERTIFICATES");
  const params = await searchParams;
  const today = new Date().toISOString().slice(0, 10);
  const signErrors = parseSignErrors(params.signErrors);
  const q = normalizeSearch(params.q);
  const perPage = normalizePerPage(params.perPage);
  const requestedPage = parsePositiveInteger(params.page, 1);
  const where: Prisma.CertificateWhereInput = {
    deletedAt: null,
    ...certificateSearchWhere(q, user.role !== "LECTOR"),
  };
  const totalCertificates = await prisma.certificate.count({ where });
  const totalPages = Math.max(1, Math.ceil(totalCertificates / perPage));
  const currentPage = Math.min(requestedPage, totalPages);
  const skip = (currentPage - 1) * perPage;
  const [certificates, pendingCertificates] = await Promise.all([
    prisma.certificate.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: perPage,
    }),
    prisma.certificate.findMany({
      where: { deletedAt: null, status: "PENDING_SIGNATURE" },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
  ]);
  const userIds = [
    ...new Set(
      [...certificates, ...pendingCertificates].flatMap((certificate) => [
        certificate.createdByUserId ?? certificate.issuedByUserId,
        certificate.signedByUserId,
        certificate.revokedByUserId,
        certificate.rejectedByUserId,
      ]).filter(Boolean) as string[],
    ),
  ];
  const users = await prisma.user.findMany({
    where: { id: { in: userIds } },
    select: { id: true, name: true },
  });
  const usersById = new Map(users.map((entry) => [entry.id, entry.name]));
  const canIssue = can(user.role, "ISSUE_CERTIFICATE");
  const canSign = can(user.role, "SIGN_CERTIFICATE");
  const canReject = can(user.role, "REJECT_CERTIFICATE");
  const canRevoke = can(user.role, "REVOKE_CERTIFICATE");
  const canDelete = can(user.role, "DELETE_CERTIFICATE");
  const issueButtonText = user.role === "ADMIN" ? "Emitir y firmar" : "Crear pendiente";
  const batchButtonText = user.role === "ADMIN" ? "Emitir y firmar lote" : "Crear lote pendiente";
  const firstVisible = totalCertificates === 0 ? 0 : skip + 1;
  const lastVisible = Math.min(skip + certificates.length, totalCertificates);

  return (
    <>
      <header className="page-header">
        <div>
          <p className="eyebrow">Certificados digitales</p>
          <h1 className="page-title">Emisión, firma y consulta</h1>
          <p className="page-description">
            Emite, firma y consulta certificados digitales desde un solo lugar.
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
      {signErrors.length > 0 ? (
        <div className="notice">
          <strong>Errores de firma:</strong>
          <ul className="error-list">
            {signErrors.map((error) => (
              <li key={`${error.certificateId}-${error.message}`}><span className="hash">{error.certificateId}</span>: {error.message}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {params.revoked ? <div className="notice">Certificado revocado correctamente.</div> : null}
      {params.rejected ? <div className="notice">Certificado rechazado correctamente.</div> : null}
      {params.deleted ? <div className="notice">Certificado eliminado de los listados activos.</div> : null}
      {params.duplicate ? (
        <div className="notice" style={{ borderColor: "#fecdd3", background: "#fff1f2", color: "#be123c" }}>
          Ya existe un certificado vigente o pendiente para esta persona en este curso. Si necesitas corregirlo, primero revoca o rechaza el certificado anterior.
        </div>
      ) : null}

      {canIssue ? (
        <section className="grid grid-2" style={{ marginBottom: 18 }}>
          <div className="card">
            <h2 className="section-title">Emisión individual</h2>
            <form action={issueCertificateAction} className="form-grid">
              <div className="grid grid-2">
                <div className="field">
                  <label htmlFor="firstName">Nombre(s)</label>
                  <input id="firstName" name="firstName" required />
                </div>
                <div className="field">
                  <label htmlFor="lastName">Apellido(s)</label>
                  <input id="lastName" name="lastName" required />
                </div>
              </div>
              <div className="grid grid-2">
                <div className="field">
                  <label htmlFor="birthDate">Fecha de nacimiento</label>
                  <input id="birthDate" name="birthDate" type="date" required />
                </div>
                <div className="field">
                  <label htmlFor="curp">CURP</label>
                  <input id="curp" name="curp" required minLength={18} maxLength={18} />
                </div>
              </div>
              <div className="grid grid-2">
                <div className="field">
                  <label htmlFor="email">Correo electrónico</label>
                  <input id="email" name="email" type="email" required />
                </div>
                <div className="field">
                  <label htmlFor="course">Curso o programa</label>
                  <input id="course" name="course" required />
                </div>
              </div>
              <div className="grid grid-2">
                <div className="field">
                  <label htmlFor="courseStartDate">Fecha de inicio</label>
                  <input id="courseStartDate" name="courseStartDate" type="date" required />
                </div>
                <div className="field">
                  <label htmlFor="courseEndDate">Fecha de término</label>
                  <input id="courseEndDate" name="courseEndDate" type="date" required />
                </div>
              </div>
              <div className="grid grid-2">
                <div className="field">
                  <label htmlFor="grade">Calificación</label>
                  <input id="grade" name="grade" type="number" min="0" max="100" step="0.01" inputMode="decimal" required />
                </div>
                <div className="field">
                  <label htmlFor="result">Resultado</label>
                  <select id="result" name="result" required defaultValue="ACREDITADO">
                    <option value="ACREDITADO">Acreditado</option>
                    <option value="NO_ACREDITADO">No acreditado</option>
                    <option value="PENDIENTE">Pendiente</option>
                  </select>
                </div>
              </div>
              <div className="field">
                <label htmlFor="issueDate">Fecha de emisión</label>
                <input id="issueDate" name="issueDate" type="date" required defaultValue={today} />
              </div>
              <div className="field">
                <label htmlFor="observations">Observaciones opcionales</label>
                <textarea id="observations" name="observations" />
              </div>
              <p className="page-description" style={{ margin: 0 }}>
                Se bloquean duplicados vigentes o pendientes para la misma persona y el mismo curso.
              </p>
              <button className="button" type="submit"><Plus size={17} /> {issueButtonText}</button>
            </form>
          </div>

          <div className="card">
            <h2 className="section-title">Emisión en lote</h2>
            <BatchCertificateForm action={issueBatchCertificatesAction} submitLabel={batchButtonText} />
          </div>
        </section>
      ) : null}

      {canSign && canReject && pendingCertificates.length > 0 ? (
        <PendingCertificatesPanel
          certificates={pendingCertificates.map((certificate) => ({
            id: certificate.id,
            studentName: certificate.studentName,
            course: certificate.course,
            grade: formatGrade(certificate.grade),
            createdBy: userLabel(usersById, certificate.createdByUserId ?? certificate.issuedByUserId),
            issueDate: formatDate(certificate.issueDate),
          }))}
          signAction={signCertificatesAction}
          rejectAction={rejectCertificateAction}
        />
      ) : null}

      <section className="card">
        <h2 className="section-title">Certificados registrados</h2>
        <form action="/dashboard/certificates" className="certificate-toolbar">
          <input type="hidden" name="page" value="1" />
          <input type="hidden" name="perPage" value={perPage} />
          <div className="field certificate-search">
            <label htmlFor="certificateSearch">Buscar</label>
            <div className="input-with-icon">
              <Search size={16} />
              <input
                id="certificateSearch"
                name="q"
                defaultValue={q}
                placeholder="Buscar por folio, persona, curso, estado o resultado..."
              />
            </div>
          </div>
          <button className="secondary-button" type="submit"><Search size={17} /> Buscar</button>
          {q ? <Link className="outline-button" href="/dashboard/certificates">Limpiar</Link> : null}
        </form>
        <div className="pagination-row">
          <p className="page-description" style={{ margin: 0 }}>
            Mostrando {firstVisible}-{lastVisible} de {totalCertificates} certificados
          </p>
          <form action="/dashboard/certificates" className="button-row">
            <input type="hidden" name="q" value={q} />
            <input type="hidden" name="page" value="1" />
            <label htmlFor="perPage" className="pagination-label">Ver:</label>
            <select id="perPage" name="perPage" defaultValue={String(perPage)}>
              <option value="5">5</option>
              <option value="10">10</option>
              <option value="20">20</option>
              <option value="50">50</option>
            </select>
            <span className="page-description" style={{ margin: 0 }}>por página</span>
            <button className="outline-button" type="submit">Aplicar</button>
          </form>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Persona</th>
                <th>Curso</th>
                <th>Resultado / calificación</th>
                <th>Estado</th>
                <th>Fechas</th>
                <th>Datos internos</th>
                <th>Creado / firma</th>
                <th>Huella</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {certificates.length === 0 ? (
                <tr>
                  <td colSpan={10}>
                    <p className="page-description" style={{ margin: 0 }}>No hay certificados que coincidan con la búsqueda.</p>
                  </td>
                </tr>
              ) : null}
              {certificates.map((certificate) => {
                const status = certificateStatus(certificate);
                const canDownloadPdf = status === "VALID" || status === "EXPIRED";
                const canRevokeCertificate = canRevoke && (status === "VALID" || status === "EXPIRED");
                const canDeleteCertificate = canDelete && (status === "REVOKED" || status === "PENDING_SIGNATURE" || status === "REJECTED");
                return (
                  <tr key={certificate.id}>
                    <td className="hash">{certificate.id}</td>
                    <td>{certificate.studentName}</td>
                    <td>{certificate.course}</td>
                    <td>{resultLabel(certificate.result)}<br /><strong>{formatGrade(certificate.grade)}</strong></td>
                    <td><StatusPill value={status}>{certificateStatusLabel(status)}</StatusPill></td>
                    <td>
                      <strong>Emisión:</strong> {formatDate(certificate.issueDate)}
                      <br />
                      <strong>Curso:</strong> {certificate.courseStartDate ? formatDate(certificate.courseStartDate) : "-"} - {certificate.courseEndDate ? formatDate(certificate.courseEndDate) : "-"}
                      <br />
                      <span className="page-description" style={{ margin: 0 }}>{certificate.expiresAt ? `Vence ${formatDate(certificate.expiresAt)}` : "Sin vencimiento"}</span>
                    </td>
                    <td>
                      {user.role === "LECTOR" ? (
                        <span className="page-description">Datos sensibles restringidos</span>
                      ) : (
                        <>
                          <strong>CURP:</strong> <span className="hash">{certificate.curp ?? "-"}</span>
                          <br />
                          <strong>Email:</strong> {certificate.email ?? "-"}
                          <br />
                          <strong>Nacimiento:</strong> {certificate.birthDate ? formatDate(certificate.birthDate) : "-"}
                        </>
                      )}
                    </td>
                    <td>
                      <strong>Creado:</strong> {userLabel(usersById, certificate.createdByUserId ?? certificate.issuedByUserId)}
                      <br />
                      <strong>Firmado:</strong> {userLabel(usersById, certificate.signedByUserId)}
                      <br />
                      <span className="page-description" style={{ margin: 0 }}>
                        {certificate.signedAt ? formatDateTime(certificate.signedAt) : "Pendiente"}
                      </span>
                      {status === "REJECTED" ? (
                        <>
                          <br />
                          <strong>Rechazado:</strong> {userLabel(usersById, certificate.rejectedByUserId)}
                          <br />
                          <span className="page-description" style={{ margin: 0 }}>{certificate.rejectionReason ?? "Sin motivo registrado"}</span>
                        </>
                      ) : null}
                    </td>
                    <td className="hash">{truncateMiddle(certificate.contentHash)}</td>
                    <td>
                      <div className="button-row">
                        {canDownloadPdf ? (
                          <>
                            <Link
                              className="secondary-button"
                              href={`/api/certificates/${certificate.id}/pdf?disposition=inline`}
                              target="_blank"
                              rel="noreferrer"
                            >
                              <Eye size={15} /> Ver PDF
                            </Link>
                            <Link className="button" href={`/api/certificates/${certificate.id}/pdf?disposition=attachment`}>
                              <Download size={15} /> Descargar PDF
                            </Link>
                          </>
                        ) : null}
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
                              <label htmlFor={`reason-${certificate.id}`}>Motivo de revocación</label>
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
                              <input type="checkbox" name="confirmDelete" required /> Confirmo que el certificado está en un estado eliminable.
                            </label>
                            <div className="notice" style={{ borderColor: "#fecdd3", background: "#fff1f2", color: "#be123c", marginBottom: 0 }}>
                              Esta acción no debe realizarse a menos que estés seguro. El certificado dejará de estar disponible en los listados normales y la acción quedará registrada en auditoría.
                            </div>
                            <label className="button-row" style={{ justifyContent: "flex-start" }}>
                              <input type="checkbox" name="finalConfirmDelete" required /> Confirmo eliminar este certificado.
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
        <div className="pagination-row" style={{ marginTop: 14 }}>
          {currentPage > 1 ? (
            <Link className="outline-button" href={pageHref({ q, page: currentPage - 1, perPage })}>Anterior</Link>
          ) : (
            <span className="outline-button disabled-link">Anterior</span>
          )}
          <span className="selection-count">Página {currentPage} de {totalPages}</span>
          {currentPage < totalPages ? (
            <Link className="outline-button" href={pageHref({ q, page: currentPage + 1, perPage })}>Siguiente</Link>
          ) : (
            <span className="outline-button disabled-link">Siguiente</span>
          )}
        </div>
      </section>
    </>
  );
}
