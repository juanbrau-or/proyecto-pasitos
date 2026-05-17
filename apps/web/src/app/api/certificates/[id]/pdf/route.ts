import { NextResponse, type NextRequest } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { generateCertificatePdf, getCertificatePdfDownload } from "@/lib/certificates";
import { certificatesRepository } from "@/lib/db/repositories";

interface CertificatePdfRouteContext {
  params: Promise<{
    id: string;
  }>;
}

export async function GET(_request: NextRequest, context: CertificatePdfRouteContext) {
  const session = await getCurrentSession();
  if (session === null || !["ADMIN", "STAFF", "DIRECTOR"].includes(session.role)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const { id } = await context.params;
  const signedDownload = await getCertificatePdfDownload(id);
  if (signedDownload !== null) {
    return NextResponse.redirect(signedDownload.url);
  }

  const certificate = await certificatesRepository.findById(id);
  if (certificate === null) {
    return NextResponse.json({ error: "Certificado no encontrado" }, { status: 404 });
  }

  const pdfBytes =
    certificate.pdfBase64.trim() === ""
      ? await generateCertificatePdf({
          id: certificate.id,
          studentName: certificate.studentName,
          course: certificate.course,
          issueDate: new Date(certificate.issueDate),
        })
      : Buffer.from(certificate.pdfBase64, "base64");

  const responseBody = new ArrayBuffer(pdfBytes.byteLength);
  new Uint8Array(responseBody).set(pdfBytes);

  return new NextResponse(responseBody, {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `inline; filename="pasitos-certificado-${id}.pdf"`,
    },
  });
}
