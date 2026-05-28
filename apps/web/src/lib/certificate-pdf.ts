import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";
import { formatGrade, type GradeValue } from "@/lib/certificate-batch";
import { truncateMiddle } from "@/lib/hash";

export interface CertificatePdfData {
  id: string;
  studentName: string;
  course: string;
  grade: GradeValue;
  issueDate: Date;
  expiresAt?: Date | null;
  contentHash: string;
  signatureAlgorithm?: string | null;
  signingKeyId?: string | null;
}

export function appUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

export function certificateVerificationUrl(certificateId: string): string {
  return `${appUrl()}/verify/${certificateId}`;
}

function dateText(date: Date | null | undefined): string {
  if (!date) return "Sin vencimiento";
  return new Intl.DateTimeFormat("es-MX", { dateStyle: "long" }).format(date);
}

export async function generateCertificatePdf(data: CertificatePdfData): Promise<Buffer> {
  const verificationUrl = certificateVerificationUrl(data.id);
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

  page.drawRectangle({ x: 0, y: 0, width: 842, height: 595, color: rgb(0.985, 0.98, 1) });
  page.drawRectangle({ x: 0, y: 540, width: 842, height: 55, color: rgb(0.66, 0.39, 0.84) });
  page.drawRectangle({ x: 42, y: 42, width: 758, height: 470, borderColor: rgb(0.16, 0.43, 0.95), borderWidth: 2 });
  page.drawRectangle({ x: 54, y: 54, width: 734, height: 446, borderColor: rgb(0.91, 0.2, 0.47), borderWidth: 0.8 });

  page.drawText("Pasitos", { x: 360, y: 556, size: 28, font: bold, color: rgb(1, 1, 1) });
  page.drawText("Certificado digital institucional", {
    x: 294,
    y: 472,
    size: 17,
    font: regular,
    color: rgb(0.18, 0.18, 0.22),
  });

  page.drawText("Se certifica que", { x: 356, y: 420, size: 14, font: regular, color: rgb(0.35, 0.34, 0.4) });
  page.drawText(data.studentName.slice(0, 45), {
    x: 118,
    y: 360,
    size: 36,
    font: bold,
    color: rgb(0.03, 0.45, 0.68),
  });
  page.drawLine({ start: { x: 116, y: 346 }, end: { x: 572, y: 346 }, thickness: 1, color: rgb(0.66, 0.39, 0.84) });
  page.drawText("ha completado satisfactoriamente", {
    x: 252,
    y: 312,
    size: 14,
    font: regular,
    color: rgb(0.35, 0.34, 0.4),
  });
  page.drawText(data.course.slice(0, 55), { x: 118, y: 270, size: 22, font: bold, color: rgb(0.12, 0.12, 0.16) });

  page.drawText(`Emision: ${dateText(data.issueDate)}`, { x: 118, y: 225, size: 12, font: regular, color: rgb(0.28, 0.28, 0.34) });
  page.drawText(`Vencimiento: ${dateText(data.expiresAt)}`, { x: 118, y: 204, size: 12, font: regular, color: rgb(0.28, 0.28, 0.34) });
  page.drawText(`Calificacion: ${formatGrade(data.grade)}`, { x: 118, y: 183, size: 12, font: bold, color: rgb(0.03, 0.45, 0.68) });
  page.drawText("Firma criptografica GPG institucional", {
    x: 118,
    y: 148,
    size: 12,
    font: bold,
    color: rgb(0.66, 0.39, 0.84),
  });
  page.drawLine({ start: { x: 118, y: 135 }, end: { x: 360, y: 135 }, thickness: 1.1, color: rgb(0.16, 0.43, 0.95) });
  page.drawText(`ID: ${data.id}`, { x: 118, y: 111, size: 9, font: regular, color: rgb(0.32, 0.31, 0.36) });
  page.drawText(`Huella: ${truncateMiddle(data.contentHash, 18, 12)}`, {
    x: 118,
    y: 94,
    size: 8.5,
    font: regular,
    color: rgb(0.32, 0.31, 0.36),
  });
  page.drawText(`Algoritmo: ${data.signatureAlgorithm ?? "Pendiente"}`, {
    x: 118,
    y: 78,
    size: 8.5,
    font: regular,
    color: rgb(0.32, 0.31, 0.36),
  });

  page.drawImage(qrImage, { x: 632, y: 164, width: 126, height: 126 });
  page.drawText("Verificacion publica", { x: 637, y: 141, size: 10, font: bold, color: rgb(0.66, 0.39, 0.84) });
  page.drawText(verificationUrl, { x: 568, y: 122, size: 7.5, font: regular, color: rgb(0.16, 0.43, 0.95) });

  return Buffer.from(await pdf.save());
}
