import { Download, ShieldAlert, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { StatusPill } from "@/components/ui/status-pill";
import { formatGrade } from "@/lib/certificate-batch";
import { certificateStatus, certificateStatusLabel, verifyCertificateCryptography } from "@/lib/certificates";
import { prisma } from "@/lib/db/prisma";
import { formatDate, formatDateTime } from "@/lib/format";
import { truncateMiddle } from "@/lib/hash";
import { isRole, roleLabels } from "@/lib/rbac";

export default async function VerifyResultPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const certificate = await prisma.certificate.findFirst({
    where: { id, deletedAt: null },
    include: {
      signedBy: {
        select: { name: true, role: true },
      },
    },
  });

  if (!certificate) {
    return (
      <main className="verify-shell">
        <section className="card verify-card">
          <ShieldAlert color="var(--danger)" size={38} />
          <p className="eyebrow" style={{ marginTop: 16 }}>Resultado</p>
          <h1 className="page-title">Certificado no encontrado</h1>
          <p className="page-description">No existe un certificado registrado con el identificador ingresado.</p>
          <div style={{ marginTop: 18 }}><StatusPill value="NOT_FOUND">No encontrado</StatusPill></div>
          <Link className="button" href="/verify" style={{ marginTop: 22 }}>Intentar otro ID</Link>
        </section>
      </main>
    );
  }

  const status = certificateStatus(certificate);
  let cryptoStatus = "No verificada en vivo";
  if (status === "PENDING_SIGNATURE") {
    cryptoStatus = "Este certificado existe, pero aun no ha sido firmado institucionalmente.";
  } else if (status === "REJECTED") {
    cryptoStatus = "Este certificado fue rechazado y no cuenta con firma institucional.";
  } else if (status === "REVOKED") {
    cryptoStatus = "Este certificado fue revocado.";
  } else {
    try {
      const verification = await verifyCertificateCryptography(certificate.id);
      cryptoStatus = verification.found && verification.valid ? "Firma GPG valida" : "Firma GPG no valida";
    } catch {
      cryptoStatus = "Servicio de firma no disponible";
    }
  }
  const statusMessage = {
    PENDING_SIGNATURE: "Este certificado existe, pero aun no ha sido firmado institucionalmente.",
    VALID: "Este certificado esta firmado institucionalmente y vigente.",
    EXPIRED: "Este certificado fue firmado institucionalmente, pero ya vencio.",
    REVOKED: "Este certificado fue revocado.",
    REJECTED: "Este certificado fue rechazado y no cuenta con firma institucional.",
    DELETED: "Certificado no encontrado.",
    NOT_FOUND: "Certificado no encontrado.",
  }[status];
  const canDownloadPdf = status === "VALID" || status === "EXPIRED";
  const showSigner =
    Boolean(certificate.signature && certificate.signatureAlgorithm && certificate.signedAt) &&
    status !== "PENDING_SIGNATURE" &&
    status !== "REJECTED";
  const signerName = certificate.signedBy?.name ?? certificate.signedByUserId ?? "No disponible";
  const signerRole = certificate.signedBy && isRole(certificate.signedBy.role)
    ? `${certificate.signedBy.role} - ${roleLabels[certificate.signedBy.role]}`
    : "No disponible";

  return (
    <main className="verify-shell">
      <section className="card" style={{ width: "min(100%, 860px)" }}>
        <div className="page-header">
          <div>
            <p className="eyebrow">Resultado de verificacion</p>
            <h1 className="page-title">{certificate.studentName}</h1>
            <p className="page-description">{certificate.course}</p>
            <p className="page-description">{statusMessage}</p>
          </div>
          <StatusPill value={status}>{certificateStatusLabel(status)}</StatusPill>
        </div>

        <section className="grid grid-2">
          <div>
            <h2 className="section-title">Datos del certificado</h2>
            <p><strong>ID:</strong> <span className="hash">{certificate.id}</span></p>
            <p><strong>Emision:</strong> {formatDate(certificate.issueDate)}</p>
            <p><strong>Vencimiento:</strong> {certificate.expiresAt ? formatDate(certificate.expiresAt) : "Sin vencimiento"}</p>
            <p><strong>Calificacion:</strong> {formatGrade(certificate.grade)}</p>
            <p><strong>Estado de verificacion:</strong> {cryptoStatus}</p>
          </div>
          <div>
            <h2 className="section-title">Evidencia criptografica</h2>
            <p><strong>Huella:</strong></p>
            <p className="hash">{certificate.contentHash}</p>
            <p><strong>Algoritmo:</strong> {certificate.signatureAlgorithm ?? "Pendiente"}</p>
            <p><strong>Llave:</strong> <span className="hash">{certificate.signingKeyId ? truncateMiddle(certificate.signingKeyId, 14, 10) : "No disponible"}</span></p>
          </div>
        </section>

        <section style={{ marginTop: 18, borderTop: "1px solid var(--line)", paddingTop: 18 }}>
          <h2 className="section-title">Firma institucional</h2>
          {showSigner ? (
            <div className="grid grid-2">
              <div>
                <p><strong>Firmado institucionalmente por:</strong></p>
                <p style={{ marginTop: 4 }}>{signerName}</p>
                <p><strong>Rol:</strong> {signerRole}</p>
              </div>
              <div>
                <p><strong>Fecha de firma:</strong> {formatDateTime(certificate.signedAt)}</p>
                <p><strong>Algoritmo:</strong> {certificate.signatureAlgorithm}</p>
                <p><strong>Estado:</strong> {status === "REVOKED" ? "Firma existente sobre certificado revocado" : status === "EXPIRED" ? "Firma existente sobre certificado vencido" : cryptoStatus}</p>
              </div>
            </div>
          ) : (
            <p className="page-description" style={{ margin: 0 }}>{cryptoStatus}</p>
          )}
        </section>

        <div className="button-row" style={{ marginTop: 22 }}>
          {canDownloadPdf ? <Link className="button" href={`/api/certificates/${certificate.id}/pdf`}><Download size={17} /> Descargar PDF</Link> : null}
          <Link className="secondary-button" href="/verify"><ShieldCheck size={17} /> Verificar otro</Link>
        </div>
      </section>
    </main>
  );
}
