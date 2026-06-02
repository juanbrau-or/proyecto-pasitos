import { PDFDocument, type PDFFont, type PDFPage, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";
import { formatGrade, resultLabel, type GradeValue } from "@/lib/certificate-batch";
import { truncateMiddle } from "@/lib/hash";

export interface CertificatePdfData {
  id: string;
  studentName: string;
  course: string;
  courseStartDate?: Date | null;
  courseEndDate?: Date | null;
  grade: GradeValue;
  result?: string | null;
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
  if (!date) return "Sin fecha";
  return new Intl.DateTimeFormat("es-MX", { dateStyle: "long" }).format(date);
}

function drawCenteredText(page: PDFPage, text: string, y: number, size: number, font: PDFFont, color = rgb(0.13, 0.12, 0.16)) {
  const width = font.widthOfTextAtSize(text, size);
  page.drawText(text, { x: (842 - width) / 2, y, size, font, color });
}

function safeLine(text: string, max = 62): string {
  return text.length <= max ? text : `${text.slice(0, max - 1)}...`;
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
  const italic = await pdf.embedFont(StandardFonts.HelveticaOblique);
  const qrImage = await pdf.embedPng(qrPng);

  const purple = rgb(0.62, 0.24, 0.78);
  const purpleDark = rgb(0.39, 0.18, 0.62);
  const lavender = rgb(0.92, 0.82, 0.98);
  const ink = rgb(0.12, 0.12, 0.15);
  const muted = rgb(0.38, 0.35, 0.43);

  page.drawRectangle({ x: 0, y: 0, width: 842, height: 595, color: rgb(0.995, 0.992, 1) });
  page.drawRectangle({ x: 12, y: 12, width: 818, height: 571, borderColor: purple, borderWidth: 1.4 });
  page.drawRectangle({ x: 24, y: 24, width: 794, height: 547, borderColor: lavender, borderWidth: 1 });
  page.drawRectangle({ x: 54, y: 432, width: 78, height: 151, color: purple });
  page.drawRectangle({ x: 54, y: 407, width: 39, height: 39, color: purple });
  page.drawRectangle({ x: 93, y: 407, width: 39, height: 39, color: purple });

  page.drawText("Pasitos", { x: 335, y: 523, size: 46, font: bold, color: purple });
  drawCenteredText(page, "EDUCATION & HEALTH A.C.", 500, 11, bold, rgb(0.74, 0.34, 0.86));
  drawCenteredText(page, "Certificado digital institucional", 476, 12, regular, muted);

  page.drawText("NO. DE CERTIFICADO", { x: 638, y: 520, size: 10, font: bold, color: ink });
  page.drawRectangle({ x: 628, y: 492, width: 168, height: 24, borderColor: purple, borderWidth: 1, color: rgb(1, 1, 1) });
  page.drawText(data.id.slice(0, 26), { x: 642, y: 499, size: 11, font: bold, color: purpleDark });
  page.drawText("Emitido el", { x: 648, y: 466, size: 10, font: bold, color: purpleDark });
  page.drawText(dateText(data.issueDate), { x: 648, y: 451, size: 9.5, font: regular, color: ink });

  page.drawText("CAPACITACION", { x: 65, y: 508, size: 8.5, font: bold, color: rgb(1, 1, 1) });
  page.drawText("QUE", { x: 81, y: 493, size: 8.5, font: bold, color: rgb(1, 1, 1) });
  page.drawText("TRANSFORMA", { x: 64, y: 478, size: 8.5, font: bold, color: rgb(1, 1, 1) });
  page.drawText("VIDAS", { x: 78, y: 463, size: 8.5, font: bold, color: rgb(1, 1, 1) });

  drawCenteredText(page, "CERTIFICADO DE PARTICIPACION", 422, 28, bold, ink);
  page.drawLine({ start: { x: 256, y: 405 }, end: { x: 363, y: 405 }, thickness: 1, color: lavender });
  page.drawRectangle({ x: 374, y: 394, width: 94, height: 23, color: purple });
  page.drawText(resultLabel(data.result).toUpperCase(), { x: 388, y: 401, size: 9.5, font: bold, color: rgb(1, 1, 1) });
  page.drawLine({ start: { x: 481, y: 405 }, end: { x: 587, y: 405 }, thickness: 1, color: lavender });

  drawCenteredText(page, "Se certifica que:", 364, 13, regular, ink);
  drawCenteredText(page, safeLine(data.studentName, 42), 320, 34, bold, ink);
  page.drawLine({ start: { x: 222, y: 303 }, end: { x: 620, y: 303 }, thickness: 1.2, color: lavender });
  drawCenteredText(page, "ha completado satisfactoriamente el programa de capacitacion en:", 272, 12, regular, ink);
  drawCenteredText(page, safeLine(data.course, 42).toUpperCase(), 226, 30, bold, purpleDark);

  const courseDates = data.courseStartDate || data.courseEndDate
    ? `Periodo: ${dateText(data.courseStartDate)} al ${dateText(data.courseEndDate)}`
    : "Periodo: no especificado";
  drawCenteredText(page, courseDates, 203, 10.5, regular, muted);
  drawCenteredText(page, `Calificacion: ${formatGrade(data.grade)}   |   Resultado: ${resultLabel(data.result)}`, 184, 11.5, bold, muted);

  page.drawText("Firma digital institucional", { x: 112, y: 118, size: 12, font: bold, color: purpleDark });
  page.drawLine({ start: { x: 112, y: 106 }, end: { x: 328, y: 106 }, thickness: 1, color: lavender });
  page.drawText(`Algoritmo: ${data.signatureAlgorithm ?? "GPG"}`, { x: 112, y: 86, size: 8.5, font: regular, color: muted });
  page.drawText(`Huella: ${truncateMiddle(data.contentHash, 18, 12)}`, { x: 112, y: 72, size: 8.5, font: regular, color: muted });
  page.drawText("Documento emitido con firma digital y protegido contra alteraciones.", { x: 112, y: 54, size: 8.5, font: italic, color: muted });

  page.drawRectangle({ x: 615, y: 60, width: 170, height: 120, borderColor: lavender, borderWidth: 1 });
  page.drawImage(qrImage, { x: 628, y: 88, width: 72, height: 72 });
  page.drawText("FOLIO DE VERIFICACION", { x: 708, y: 145, size: 8.5, font: bold, color: purpleDark });
  page.drawText(data.id.slice(0, 18), { x: 708, y: 126, size: 10, font: bold, color: purple });
  page.drawText("Escanea el QR o ingresa a:", { x: 708, y: 103, size: 7.5, font: regular, color: ink });
  page.drawText(verificationUrl.replace("https://", "").replace("http://", ""), { x: 708, y: 89, size: 6.3, font: regular, color: purpleDark });
  page.drawText("No contiene CURP, fecha de nacimiento ni correo.", { x: 628, y: 70, size: 7, font: regular, color: muted });

  return Buffer.from(await pdf.save());
}
