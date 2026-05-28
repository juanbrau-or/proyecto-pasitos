import { Download, ShieldAlert, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { StatusPill } from "@/components/ui/status-pill";
import { formatGrade } from "@/lib/certificate-batch";
import { certificateStatus, certificateStatusLabel, verifyCertificateCryptography } from "@/lib/certificates";
import { prisma } from "@/lib/db/prisma";
import { formatDate, formatDateTime } from "@/lib/format";
import { truncateMiddle } from "@/lib/hash";

export default async function VerifyResultPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const certificate = await prisma.certificate.findFirst({ where: { id, deletedAt: null } });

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
    EXPIRED: "Este certificado fue emitido, pero esta vencido.",
    REVOKED: "Este certificado fue revocado.",
    REJECTED: "Este certificado fue rechazado y no cuenta con firma institucional.",
    DELETED: "Certificado no encontrado.",
    NOT_FOUND: "Certificado no encontrado.",
  }[status];
  const canDownloadPdf = status === "VALID" || status === "EXPIRED";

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
            <p><strong>Firma:</strong> {cryptoStatus}</p>
            <p><strong>Firmado el:</strong> {certificate.signedAt ? formatDateTime(certificate.signedAt) : "Pendiente"}</p>
          </div>
          <div>
            <h2 className="section-title">Evidencia criptografica</h2>
            <p><strong>Huella:</strong></p>
            <p className="hash">{certificate.contentHash}</p>
            <p><strong>Algoritmo:</strong> {certificate.signatureAlgorithm ?? "Pendiente"}</p>
            <p><strong>Llave:</strong> <span className="hash">{certificate.signingKeyId ? truncateMiddle(certificate.signingKeyId, 14, 10) : "No disponible"}</span></p>
          </div>
        </section>

        <div className="button-row" style={{ marginTop: 22 }}>
          {canDownloadPdf ? <Link className="button" href={`/api/certificates/${certificate.id}/pdf`}><Download size={17} /> Descargar PDF</Link> : null}
          <Link className="secondary-button" href="/verify"><ShieldCheck size={17} /> Verificar otro</Link>
        </div>
      </section>
    </main>
  );
}
