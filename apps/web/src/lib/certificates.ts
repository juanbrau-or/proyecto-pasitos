import "server-only";

import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";
import { certificatesRepository } from "@/lib/db/repositories";
import { createPresignedReadUrl } from "@/lib/storage";

export interface CertificatePdfData {
  id: string;
  studentName: string;
  course: string;
  issueDate: Date;
}

function getAppUrl(): string {
  const configuredUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (configuredUrl !== undefined && configuredUrl.trim() !== "") {
    return configuredUrl.replace(/\/$/, "");
  }
  return "http://localhost:3000";
}

function formatDate(date: Date): string {
  return new Intl.DateTimeFormat("es-MX", { dateStyle: "long" }).format(date);
}

export function getCertificateVerificationUrl(certificateId: string): string {
  return `${getAppUrl()}/verify/${certificateId}`;
}

export function getCertificateStorageKey(certificateId: string): string {
  return `certificates/${certificateId}/pasitos-certificado-${certificateId}.pdf`;
}

export async function generateCertificatePdf(data: CertificatePdfData): Promise<Buffer> {
  const verificationUrl = getCertificateVerificationUrl(data.id);
  const qrPng = await QRCode.toBuffer(verificationUrl, {
    type: "png",
    margin: 1,
    width: 180,
    errorCorrectionLevel: "M",
  });

  const pdf = await PDFDocument.create();
  const page = pdf.addPage([842, 595]);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const qrImage = await pdf.embedPng(qrPng);

  page.drawRectangle({ x: 0, y: 0, width: 842, height: 595, color: rgb(0.985, 0.98, 0.96) });
  page.drawRectangle({ x: 36, y: 36, width: 770, height: 523, borderColor: rgb(0.06, 0.35, 0.29), borderWidth: 3 });
  page.drawRectangle({ x: 52, y: 52, width: 738, height: 491, borderColor: rgb(0.78, 0.70, 0.56), borderWidth: 1 });

  page.drawText("PASITOS", { x: 344, y: 500, size: 36, font: bold, color: rgb(0.04, 0.27, 0.23) });
  page.drawText("Certificado Oficial de Participacion", {
    x: 258,
    y: 462,
    size: 18,
    font: regular,
    color: rgb(0.22, 0.20, 0.17),
  });

  page.drawText("Se certifica que", { x: 355, y: 404, size: 15, font: regular, color: rgb(0.32, 0.29, 0.25) });
  page.drawText(data.studentName, { x: 156, y: 344, size: 38, font: bold, color: rgb(0.06, 0.39, 0.33) });
  page.drawLine({ start: { x: 150, y: 331 }, end: { x: 540, y: 331 }, thickness: 1, color: rgb(0.78, 0.70, 0.56) });
  page.drawText("ha completado satisfactoriamente el curso", {
    x: 244,
    y: 296,
    size: 15,
    font: regular,
    color: rgb(0.32, 0.29, 0.25),
  });
  page.drawText(data.course, { x: 150, y: 252, size: 24, font: bold, color: rgb(0.18, 0.18, 0.16) });
  page.drawText(`Fecha de emision: ${formatDate(data.issueDate)}`, {
    x: 150,
    y: 205,
    size: 13,
    font: regular,
    color: rgb(0.32, 0.29, 0.25),
  });
  page.drawText("Firma digital institucional", { x: 150, y: 144, size: 12, font: bold, color: rgb(0.04, 0.27, 0.23) });
  page.drawLine({ start: { x: 150, y: 132 }, end: { x: 354, y: 132 }, thickness: 1.2, color: rgb(0.06, 0.35, 0.29) });
  page.drawText(`ID criptografico: ${data.id}`, { x: 150, y: 106, size: 9, font: regular, color: rgb(0.42, 0.39, 0.34) });

  page.drawImage(qrImage, { x: 623, y: 147, width: 136, height: 136 });
  page.drawText("Validacion publica", { x: 632, y: 125, size: 10, font: bold, color: rgb(0.04, 0.27, 0.23) });
  page.drawText(verificationUrl, { x: 540, y: 104, size: 8, font: regular, color: rgb(0.16, 0.31, 0.58) });

  const bytes = await pdf.save();
  return Buffer.from(bytes);
}

export async function getCertificatePdfDownload(
  certificateId: string,
): Promise<{ url: string; expiresAt: string } | null> {
  const certificate = await certificatesRepository.findById(certificateId);
  if (certificate?.pdfStorageKey === undefined || certificate.pdfStorageKey === null) {
    return null;
  }
  return createPresignedReadUrl(certificate.pdfStorageKey, "application/pdf");
}
