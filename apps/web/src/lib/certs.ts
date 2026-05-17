import "server-only";

import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";
import { certificatesRepository } from "@/lib/db/repositories";
import { recordAuditLog } from "@/lib/audit";
import type { AuthSession } from "@/types/auth";
import type { CertificateRecord } from "@/types/domain";

export interface CertificateInput {
  studentName: string;
  course: string;
  host: string;
}

export async function generateCertificate(
  input: CertificateInput,
  session: AuthSession,
): Promise<CertificateRecord> {
  const id = crypto.randomUUID();
  const issueDate = new Date().toISOString();
  const normalizedHost = input.host.startsWith("http") ? input.host : `https://${input.host}`;
  const qrCodeUrl = `${normalizedHost}/verify/${id}`;
  const pdfBytes = await buildCertificatePdf({
    id,
    studentName: input.studentName,
    course: input.course,
    issueDate,
    qrCodeUrl,
  });

  const certificate = await certificatesRepository.create({
    id,
    studentName: input.studentName,
    course: input.course,
    issueDate,
    issuedByUserId: session.userId,
    qrCodeUrl,
    pdfBase64: Buffer.from(pdfBytes).toString("base64"),
  });
  await recordAuditLog({ session, action: "WRITE", resourceId: id, status: "SUCCESS" });
  return certificate;
}

export async function buildCertificatePdf(input: {
  id: string;
  studentName: string;
  course: string;
  issueDate: string;
  qrCodeUrl: string;
}): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([842, 595]);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const qrDataUrl = await QRCode.toDataURL(input.qrCodeUrl, { margin: 1, width: 160 });
  const qrImage = await pdf.embedPng(qrDataUrl);
  const issuedDate = new Intl.DateTimeFormat("es-MX", { dateStyle: "long" }).format(new Date(input.issueDate));

  page.drawRectangle({ x: 35, y: 35, width: 772, height: 525, borderColor: rgb(0.12, 0.37, 0.32), borderWidth: 3 });
  page.drawText("PASITOS", { x: 354, y: 500, size: 34, font: bold, color: rgb(0.08, 0.29, 0.26) });
  page.drawText("Certificado oficial de participacion", {
    x: 265,
    y: 462,
    size: 20,
    font: regular,
    color: rgb(0.18, 0.18, 0.18),
  });
  page.drawText("Se otorga a", { x: 374, y: 395, size: 16, font: regular });
  page.drawText(input.studentName, { x: 180, y: 340, size: 36, font: bold, color: rgb(0.1, 0.45, 0.4) });
  page.drawText(`Por completar satisfactoriamente: ${input.course}`, {
    x: 180,
    y: 292,
    size: 18,
    font: regular,
    color: rgb(0.16, 0.16, 0.16),
  });
  page.drawText(`Fecha de expedicion: ${issuedDate}`, { x: 180, y: 245, size: 14, font: regular });
  page.drawText(`ID: ${input.id}`, { x: 180, y: 218, size: 10, font: regular, color: rgb(0.35, 0.35, 0.35) });
  page.drawImage(qrImage, { x: 612, y: 142, width: 145, height: 145 });
  page.drawText("Verificacion publica", { x: 622, y: 122, size: 11, font: bold });
  page.drawText(input.qrCodeUrl, { x: 180, y: 105, size: 9, font: regular, color: rgb(0.15, 0.31, 0.61) });

  return pdf.save();
}

export async function getCertificatePdfBytes(id: string): Promise<Uint8Array | null> {
  const certificate = await certificatesRepository.findById(id);
  if (certificate === null) {
    return null;
  }

  if (certificate.pdfBase64.trim() !== "") {
    return Uint8Array.from(Buffer.from(certificate.pdfBase64, "base64"));
  }

  return buildCertificatePdf(certificate);
}
