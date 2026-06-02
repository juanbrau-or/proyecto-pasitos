import { Download, ExternalLink, ShieldAlert, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { StatusPill } from "@/components/ui/status-pill";
import { formatGrade, resultLabel } from "@/lib/certificate-batch";
import {
  certificateStatus,
  verifyCertificateCryptography,
  type CertificateCryptoVerification,
} from "@/lib/certificates";
import { prisma } from "@/lib/db/prisma";
import { formatDate, formatDateTime } from "@/lib/format";
import { truncateMiddle } from "@/lib/hash";
import { isRole, roleLabels } from "@/lib/rbac";
import type { CertificateStatus } from "@/types/domain";

const statusHeadlines: Record<CertificateStatus, string> = {
  VALID: "Certificado valido y vigente",
  EXPIRED: "Certificado firmado, pero vencido",
  PENDING_SIGNATURE: "Este certificado existe, pero aun no cuenta con firma institucional.",
  REJECTED: "Este certificado fue rechazado y no cuenta con firma institucional valida.",
  REVOKED: "Este certificado fue revocado.",
  DELETED: "Certificado no encontrado.",
  NOT_FOUND: "Certificado no encontrado.",
};

function cryptoStatusLabel(verification: CertificateCryptoVerification): string {
  switch (verification.status) {
    case "valid":
      return "Firma institucional valida";
    case "invalid":
      return "Firma GPG no valida";
    case "service-unavailable":
      return "Firma no verificable: servicio GPG no disponible";
    case "canonical-payload-hash-mismatch":
      return "La huella del payload firmado no coincide con el payload guardado";
    case "legacy-missing-payload":
      return "Firma no verificable: falta el payload firmado";
    case "missing-signature":
      return "Faltan datos de firma institucional";
    case "pending-signature":
      return "Pendiente de firma institucional";
    case "rejected":
      return "Certificado rechazado";
    case "revoked":
      return "Certificado revocado";
    case "deleted":
    case "not-found":
      return "Certificado no encontrado";
    default:
      return "Firma no verificable";
  }
}

function primaryHeadline(status: CertificateStatus, verification: CertificateCryptoVerification): string {
  if (verification.status === "invalid" || verification.status === "canonical-payload-hash-mismatch") {
    return "Firma institucional no valida";
  }
  if (verification.status === "legacy-missing-payload") {
    return "Certificado heredado sin evidencia criptografica completa";
  }
  if (verification.status === "missing-signature") {
    return "Certificado firmado incompleto";
  }
  return statusHeadlines[status];
}

function primaryStatusPill(status: CertificateStatus, verification: CertificateCryptoVerification): string {
  if (
    verification.status === "invalid" ||
    verification.status === "canonical-payload-hash-mismatch" ||
    verification.status === "legacy-missing-payload" ||
    verification.status === "missing-signature"
  ) {
    return "ERROR";
  }
  return status;
}

function primaryPillLabel(status: CertificateStatus, verification: CertificateCryptoVerification): string {
  if (verification.status === "invalid" || verification.status === "canonical-payload-hash-mismatch") return "Firma no valida";
  if (verification.status === "legacy-missing-payload") return "Firma no verificable";
  if (verification.status === "missing-signature") return "Firma incompleta";
  if (status === "VALID") return "Valido";
  if (status === "EXPIRED") return "Vencido";
  if (status === "PENDING_SIGNATURE") return "Pendiente";
  if (status === "REJECTED") return "Rechazado";
  if (status === "REVOKED") return "Revocado";
  return "No encontrado";
}

function trustMessage(status: CertificateStatus, verification: CertificateCryptoVerification): string {
  if (verification.status === "invalid") {
    return "La firma GPG no coincide con los datos registrados. Contacta a Pasitos antes de confiar en este certificado.";
  }
  if (verification.status === "canonical-payload-hash-mismatch") {
    return "El payload firmado guardado no coincide con su huella. Este certificado requiere revision interna.";
  }
  if (verification.status === "legacy-missing-payload") {
    return "Este certificado fue creado antes de la evidencia criptografica actual o no tiene el payload firmado persistido.";
  }
  if (verification.status === "service-unavailable") {
    return "El certificado tiene firma institucional registrada, pero no fue posible verificarla en vivo en este momento.";
  }
  if (verification.status === "missing-signature") {
    return "El registro aparece como firmado, pero no tiene todos los datos criptograficos necesarios.";
  }
  if (status === "VALID") {
    return "La informacion registrada coincide con una firma institucional vigente.";
  }
  if (status === "EXPIRED") {
    return "La firma institucional es valida, pero la fecha de vencimiento ya paso.";
  }
  if (status === "PENDING_SIGNATURE") {
    return "No debe usarse como constancia validada hasta que ADMIN la firme institucionalmente.";
  }
  if (status === "REJECTED") {
    return "Este registro no fue aprobado para firma institucional.";
  }
  if (status === "REVOKED") {
    return "La constancia fue revocada y ya no debe aceptarse como valida.";
  }
  return "No hay un certificado publico disponible con ese identificador.";
}

function canShowPdf(status: CertificateStatus, verification: CertificateCryptoVerification, hasSignature: boolean): boolean {
  if (!hasSignature || (status !== "VALID" && status !== "EXPIRED")) return false;
  return !["invalid", "canonical-payload-hash-mismatch", "legacy-missing-payload", "missing-signature"].includes(verification.status);
}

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
  const verification = await verifyCertificateCryptography(certificate.id);
  const headline = primaryHeadline(status, verification);
  const pdfAvailable = canShowPdf(status, verification, Boolean(certificate.signature));
  const signerName = certificate.signedBy?.name ?? certificate.signedByUserId ?? "No disponible";
  const signerRole = certificate.signedBy && isRole(certificate.signedBy.role)
    ? `${certificate.signedBy.role} - ${roleLabels[certificate.signedBy.role]}`
    : "No disponible";

  return (
    <main className="verify-shell">
      <section className="card verify-result-card">
        <div className="verify-primary">
          <div className="verify-primary-top">
            <div className="verify-mark">
              {status === "VALID" && verification.valid ? <ShieldCheck size={30} /> : <ShieldAlert size={30} />}
            </div>
            <StatusPill value={primaryStatusPill(status, verification)}>{primaryPillLabel(status, verification)}</StatusPill>
          </div>

          <div>
            <p className="eyebrow">Resultado de verificacion</p>
            <h1 className="page-title">{certificate.studentName}</h1>
            <h2 className="verify-headline">{headline}</h2>
            <p className="page-description">{trustMessage(status, verification)}</p>
          </div>

          <dl className="certificate-summary">
            <div>
              <dt>Curso</dt>
              <dd>{certificate.course}</dd>
            </div>
            <div>
              <dt>Resultado</dt>
              <dd>{resultLabel(certificate.result)}</dd>
            </div>
            <div>
              <dt>Calificacion</dt>
              <dd>{formatGrade(certificate.grade)}</dd>
            </div>
            <div>
              <dt>Emision</dt>
              <dd>{formatDate(certificate.issueDate)}</dd>
            </div>
            <div>
              <dt>Periodo</dt>
              <dd>{formatDate(certificate.courseStartDate)} - {formatDate(certificate.courseEndDate)}</dd>
            </div>
          </dl>

          <p className="verification-line">{cryptoStatusLabel(verification)}</p>

          <div className="button-row">
            {pdfAvailable ? (
              <>
                <Link
                  className="button"
                  href={`/api/certificates/${certificate.id}/pdf?disposition=inline`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <ExternalLink size={17} /> Ver PDF
                </Link>
                <Link className="secondary-button" href={`/api/certificates/${certificate.id}/pdf?disposition=attachment`}>
                  <Download size={17} /> Descargar PDF
                </Link>
              </>
            ) : (
              <p className="page-description" style={{ margin: 0 }}>
                El PDF solo esta disponible para certificados firmados que no esten rechazados, revocados ni eliminados.
              </p>
            )}
            <Link className="outline-button" href="/verify">Verificar otro</Link>
            <Link className="outline-button" href="/aviso-de-privacidad">Aviso de privacidad</Link>
          </div>
        </div>

        <details className="technical-details">
          <summary>Mas informacion tecnica y criptografica</summary>
          <div className="technical-grid">
            <div>
              <h2 className="section-title">Identidad del certificado</h2>
              <p><strong>ID:</strong> <span className="hash">{certificate.id}</span></p>
              <p><strong>Estado interno:</strong> {certificate.status}</p>
              <p><strong>Creado:</strong> {formatDateTime(certificate.createdAt)}</p>
              <p><strong>Hash:</strong> SHA-256</p>
              <p><strong>Huella:</strong></p>
              <p className="hash">{certificate.contentHash}</p>
              <p><strong>Payload firmado:</strong> {certificate.canonicalPayload ? "Persistido internamente, no publico por contener datos personales." : "No disponible"}</p>
              <p><strong>Hash del payload firmado:</strong></p>
              <p className="hash">{certificate.canonicalPayloadHash ?? "No disponible"}</p>
              {verification.expectedCanonicalPayloadHash ? (
                <>
                  <p><strong>Hash recalculado del payload:</strong></p>
                  <p className="hash">{verification.expectedCanonicalPayloadHash}</p>
                </>
              ) : null}
              {typeof verification.canonicalPayloadMatchesCurrentData === "boolean" ? (
                <p>
                  <strong>Payload vs datos actuales:</strong>{" "}
                  {verification.canonicalPayloadMatchesCurrentData ? "Coincide" : "No coincide"}
                </p>
              ) : null}
            </div>

            <div>
              <h2 className="section-title">Firma institucional</h2>
              <p><strong>Estado criptografico:</strong> {cryptoStatusLabel(verification)}</p>
              <p><strong>Algoritmo:</strong> {certificate.signatureAlgorithm ?? "Pendiente"}</p>
              <p>
                <strong>Llave:</strong>{" "}
                <span className="hash">{certificate.signingKeyId ? truncateMiddle(certificate.signingKeyId, 14, 10) : "No disponible"}</span>
              </p>
              <p><strong>Fingerprint verificado:</strong> <span className="hash">{verification.fingerprint ?? "No disponible"}</span></p>
              <p><strong>Firmado por:</strong> {certificate.signedAt ? signerName : "No disponible"}</p>
              <p><strong>Rol del firmante:</strong> {certificate.signedAt ? signerRole : "No disponible"}</p>
              <p><strong>Fecha de firma:</strong> {certificate.signedAt ? formatDateTime(certificate.signedAt) : "Pendiente"}</p>
            </div>
          </div>

          {certificate.revokedAt ? (
            <div className="technical-note">
              <strong>Revocacion:</strong> {formatDateTime(certificate.revokedAt)}. {certificate.revocationReason ?? "Sin motivo publico registrado."}
            </div>
          ) : null}

          {certificate.rejectedAt ? (
            <div className="technical-note">
              <strong>Rechazo:</strong> {formatDateTime(certificate.rejectedAt)}. {certificate.rejectionReason ?? "Sin motivo publico registrado."}
            </div>
          ) : null}

          <div className="technical-note">
            <strong>Firma ASCII-armored:</strong>
            {certificate.signature ? <pre className="signature-box">{certificate.signature}</pre> : <p>No disponible.</p>}
          </div>

          <div className="technical-note">
            <strong>Privacidad:</strong> el payload canonico completo no se muestra publicamente porque protege datos internos como CURP, fecha de nacimiento y correo electronico.
          </div>
        </details>
      </section>
    </main>
  );
}
