import { Download, ShieldAlert, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { StatusPill } from "@/components/ui/status-pill";
import { certificateStatus, certificateStatusLabel, verifyCertificateCryptography } from "@/lib/certificates";
import { prisma } from "@/lib/db/prisma";
import { formatDate, formatDateTime } from "@/lib/format";
import { truncateMiddle } from "@/lib/hash";

export default async function VerifyResultPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const certificate = await prisma.certificate.findUnique({ where: { id } });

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
  try {
    const verification = await verifyCertificateCryptography(certificate.id);
    cryptoStatus = verification.found && verification.valid ? "Firma GPG valida" : "Firma GPG no valida";
  } catch {
    cryptoStatus = "Servicio de firma no disponible";
  }

  return (
    <main className="verify-shell">
      <section className="card" style={{ width: "min(100%, 860px)" }}>
        <div className="page-header">
          <div>
            <p className="eyebrow">Resultado de verificacion</p>
            <h1 className="page-title">{certificate.studentName}</h1>
            <p className="page-description">{certificate.course}</p>
          </div>
          <StatusPill value={status}>{certificateStatusLabel(status)}</StatusPill>
        </div>

        <section className="grid grid-2">
          <div>
            <h2 className="section-title">Datos del certificado</h2>
            <p><strong>ID:</strong> <span className="hash">{certificate.id}</span></p>
            <p><strong>Emision:</strong> {formatDate(certificate.issueDate)}</p>
            <p><strong>Vencimiento:</strong> {certificate.expiresAt ? formatDate(certificate.expiresAt) : "Sin vencimiento"}</p>
            <p><strong>Firma:</strong> {cryptoStatus}</p>
            <p><strong>Firmado el:</strong> {formatDateTime(certificate.signedAt)}</p>
          </div>
          <div>
            <h2 className="section-title">Evidencia criptografica</h2>
            <p><strong>Huella:</strong></p>
            <p className="hash">{certificate.contentHash}</p>
            <p><strong>Algoritmo:</strong> {certificate.signatureAlgorithm}</p>
            <p><strong>Llave:</strong> <span className="hash">{certificate.signingKeyId ? truncateMiddle(certificate.signingKeyId, 14, 10) : "No disponible"}</span></p>
          </div>
        </section>

        <div className="button-row" style={{ marginTop: 22 }}>
          <Link className="button" href={`/api/certificates/${certificate.id}/pdf`}><Download size={17} /> Descargar PDF</Link>
          <Link className="secondary-button" href="/verify"><ShieldCheck size={17} /> Verificar otro</Link>
        </div>
      </section>
    </main>
  );
}
