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

const pageWidth = 842;

function normalizePdfText(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function truncateTextToWidth(text: string, font: PDFFont, size: number, maxWidth: number): string {
  const clean = normalizePdfText(text);
  if (font.widthOfTextAtSize(clean, size) <= maxWidth) return clean;
  const ellipsis = "...";
  let candidate = clean;
  while (candidate.length > 0 && font.widthOfTextAtSize(`${candidate}${ellipsis}`, size) > maxWidth) {
    candidate = candidate.slice(0, -1);
  }
  return `${candidate.trimEnd()}${ellipsis}`;
}

function splitLongWord(word: string, font: PDFFont, size: number, maxWidth: number): string[] {
  if (font.widthOfTextAtSize(word, size) <= maxWidth) return [word];
  const parts: string[] = [];
  let current = "";
  for (const character of word) {
    const next = `${current}${character}`;
    if (font.widthOfTextAtSize(next, size) <= maxWidth) {
      current = next;
      continue;
    }
    if (current) parts.push(current);
    current = character;
  }
  if (current) parts.push(current);
  return parts;
}

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const words = normalizePdfText(text).split(" ").filter(Boolean);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const pieces = splitLongWord(word, font, size, maxWidth);
    for (const piece of pieces) {
      const next = current ? `${current} ${piece}` : piece;
      if (!current || font.widthOfTextAtSize(next, size) <= maxWidth) {
        current = next;
      } else {
        lines.push(current);
        current = piece;
      }
    }
  }

  if (current) lines.push(current);
  return lines.length > 0 ? lines : [""];
}

function drawTextFit({
  page,
  text,
  x,
  y,
  maxWidth,
  size,
  font,
  color = rgb(0.13, 0.12, 0.16),
  minSize = 7,
  maxLines = 1,
  lineHeight = 1.16,
  align = "left",
}: {
  page: PDFPage;
  text: string;
  x: number;
  y: number;
  maxWidth: number;
  size: number;
  font: PDFFont;
  color?: ReturnType<typeof rgb>;
  minSize?: number;
  maxLines?: number;
  lineHeight?: number;
  align?: "left" | "center" | "right";
}) {
  const { fontSize, lines } = textFitLayout({ text, font, size, minSize, maxWidth, maxLines });

  lines.forEach((line, index) => {
    const lineWidth = font.widthOfTextAtSize(line, fontSize);
    const offset =
      align === "center"
        ? (maxWidth - lineWidth) / 2
        : align === "right"
          ? maxWidth - lineWidth
          : 0;
    page.drawText(line, {
      x: x + Math.max(0, offset),
      y: y - index * fontSize * lineHeight,
      size: fontSize,
      font,
      color,
    });
  });
}

function textFitLayout({
  text,
  font,
  size,
  minSize = 7,
  maxWidth,
  maxLines = 1,
}: {
  text: string;
  font: PDFFont;
  size: number;
  minSize?: number;
  maxWidth: number;
  maxLines?: number;
}) {
  let fontSize = size;
  let lines = wrapText(text, font, fontSize, maxWidth);
  while (fontSize > minSize && lines.length > maxLines) {
    fontSize -= 0.5;
    lines = wrapText(text, font, fontSize, maxWidth);
  }
  if (lines.length > maxLines) {
    lines = lines.slice(0, maxLines);
    lines[maxLines - 1] = truncateTextToWidth(lines[maxLines - 1], font, fontSize, maxWidth);
  }

  return { fontSize, lines };
}

function drawCenteredTextFit(
  page: PDFPage,
  text: string,
  y: number,
  size: number,
  font: PDFFont,
  maxWidth: number,
  options?: Partial<Parameters<typeof drawTextFit>[0]>,
) {
  drawTextFit({
    page,
    text,
    x: (pageWidth - maxWidth) / 2,
    y,
    maxWidth,
    size,
    font,
    align: "center",
    ...options,
  });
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
  const verificationBox = {
    x: 590,
    y: 52,
    width: 210,
    height: 132,
    padding: 12,
    qrSize: 78,
  };

  page.drawRectangle({ x: 0, y: 0, width: 842, height: 595, color: rgb(0.995, 0.992, 1) });
  page.drawRectangle({ x: 12, y: 12, width: 818, height: 571, borderColor: purple, borderWidth: 1.4 });
  page.drawRectangle({ x: 24, y: 24, width: 794, height: 547, borderColor: lavender, borderWidth: 1 });
  page.drawRectangle({ x: 54, y: 432, width: 78, height: 151, color: purple });
  page.drawRectangle({ x: 54, y: 407, width: 39, height: 39, color: purple });
  page.drawRectangle({ x: 93, y: 407, width: 39, height: 39, color: purple });

  page.drawText("Pasitos", { x: 335, y: 523, size: 46, font: bold, color: purple });
  drawCenteredTextFit(page, "EDUCATION & HEALTH A.C.", 500, 11, bold, 460, { color: rgb(0.74, 0.34, 0.86) });
  drawCenteredTextFit(page, "Certificado digital institucional", 476, 12, regular, 460, { color: muted });

  page.drawText("NO. DE CERTIFICADO", { x: 638, y: 520, size: 10, font: bold, color: ink });
  page.drawRectangle({ x: 628, y: 492, width: 168, height: 24, borderColor: purple, borderWidth: 1, color: rgb(1, 1, 1) });
  drawTextFit({ page, text: data.id, x: 642, y: 499, maxWidth: 140, size: 11, minSize: 8, font: bold, color: purpleDark, align: "center" });
  page.drawText("Emitido el", { x: 648, y: 466, size: 10, font: bold, color: purpleDark });
  drawTextFit({ page, text: dateText(data.issueDate), x: 648, y: 451, maxWidth: 148, size: 9.5, minSize: 7.5, font: regular, color: ink });

  page.drawText("CAPACITACIÓN", { x: 63, y: 508, size: 8.5, font: bold, color: rgb(1, 1, 1) });
  page.drawText("QUE", { x: 81, y: 493, size: 8.5, font: bold, color: rgb(1, 1, 1) });
  page.drawText("TRANSFORMA", { x: 64, y: 478, size: 8.5, font: bold, color: rgb(1, 1, 1) });
  page.drawText("VIDAS", { x: 78, y: 463, size: 8.5, font: bold, color: rgb(1, 1, 1) });

  drawCenteredTextFit(page, "CERTIFICADO DE PARTICIPACIÓN", 422, 28, bold, 520, { color: ink, minSize: 20 });
  page.drawLine({ start: { x: 256, y: 405 }, end: { x: 363, y: 405 }, thickness: 1, color: lavender });
  page.drawRectangle({ x: 374, y: 394, width: 94, height: 23, color: purple });
  drawTextFit({ page, text: resultLabel(data.result).toUpperCase(), x: 382, y: 401, maxWidth: 78, size: 9.5, minSize: 6.5, font: bold, color: rgb(1, 1, 1), align: "center" });
  page.drawLine({ start: { x: 481, y: 405 }, end: { x: 587, y: 405 }, thickness: 1, color: lavender });

  drawCenteredTextFit(page, "Se certifica que:", 364, 13, regular, 440, { color: ink });
  const studentNameLayout = textFitLayout({ text: data.studentName, font: bold, size: 34, minSize: 20, maxWidth: 560, maxLines: 2 });
  const studentNameY = studentNameLayout.lines.length === 1 ? 300 : 336;
  drawCenteredTextFit(page, data.studentName, studentNameY, 34, bold, 560, { color: ink, minSize: 20, maxLines: 2, lineHeight: 1.08 });
  page.drawLine({ start: { x: 222, y: 286 }, end: { x: 620, y: 286 }, thickness: 1.2, color: lavender });
  drawCenteredTextFit(page, "ha completado satisfactoriamente el programa de capacitación en:", 262, 12, regular, 520, { color: ink });
  drawCenteredTextFit(page, data.course.toUpperCase(), 228, 30, bold, 600, { color: purpleDark, minSize: 17, maxLines: 2, lineHeight: 1.08 });

  const dateSummary = `Inicio del curso: ${dateText(data.courseStartDate)} | Vencimiento: ${data.expiresAt ? dateText(data.expiresAt) : "Sin vencimiento"}`;
  drawCenteredTextFit(page, dateSummary, 176, 10.5, regular, 560, { color: muted, minSize: 8.5 });
  drawCenteredTextFit(page, `Calificación: ${formatGrade(data.grade)} | Resultado: ${resultLabel(data.result)}`, 157, 11.5, bold, 560, { color: muted, minSize: 8.5 });

  page.drawText("Firma digital institucional", { x: 112, y: 118, size: 12, font: bold, color: purpleDark });
  page.drawLine({ start: { x: 112, y: 106 }, end: { x: 328, y: 106 }, thickness: 1, color: lavender });
  drawTextFit({ page, text: `Algoritmo: ${data.signatureAlgorithm ?? "GPG"}`, x: 112, y: 86, maxWidth: 216, size: 8.5, font: regular, color: muted });
  drawTextFit({ page, text: `Huella: ${truncateMiddle(data.contentHash, 18, 12)}`, x: 112, y: 72, maxWidth: 216, size: 8.5, font: regular, color: muted });
  page.drawText("Documento emitido con firma digital y protegido contra alteraciones.", { x: 112, y: 54, size: 8.5, font: italic, color: muted });

  page.drawRectangle({
    x: verificationBox.x,
    y: verificationBox.y,
    width: verificationBox.width,
    height: verificationBox.height,
    borderColor: lavender,
    borderWidth: 1,
    color: rgb(1, 1, 1),
  });
  const qrX = verificationBox.x + verificationBox.padding;
  const qrY = verificationBox.y + 38;
  const textX = qrX + verificationBox.qrSize + 14;
  const textWidth = verificationBox.width - verificationBox.padding * 2 - verificationBox.qrSize - 14;
  page.drawImage(qrImage, { x: qrX, y: qrY, width: verificationBox.qrSize, height: verificationBox.qrSize });
  drawTextFit({ page, text: "Folio de verificación", x: textX, y: verificationBox.y + 96, maxWidth: textWidth, size: 8.5, minSize: 7, font: bold, color: purpleDark, maxLines: 2 });
  drawTextFit({ page, text: data.id, x: textX, y: verificationBox.y + 72, maxWidth: textWidth, size: 10, minSize: 7.5, font: bold, color: purple, maxLines: 2 });
  page.drawText("Escanea el QR o ingresa a:", { x: textX, y: verificationBox.y + 44, size: 7.5, font: regular, color: ink });
  drawTextFit({
    page,
    text: verificationUrl.replace("https://", "").replace("http://", ""),
    x: textX,
    y: verificationBox.y + 30,
    maxWidth: textWidth,
    size: 6.3,
    minSize: 5.5,
    maxLines: 2,
    font: regular,
    color: purpleDark,
  });
  drawTextFit({
    page,
    text: "No contiene CURP, fecha de nacimiento ni correo.",
    x: verificationBox.x + verificationBox.padding,
    y: verificationBox.y + 12,
    maxWidth: verificationBox.width - verificationBox.padding * 2,
    size: 7,
    minSize: 6,
    font: regular,
    color: muted,
  });

  return Buffer.from(await pdf.save());
}
