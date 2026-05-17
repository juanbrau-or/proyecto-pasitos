import { NextResponse, type NextRequest } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { getCertificatePdfBytes } from "@/lib/certs";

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
  const pdfBytes = await getCertificatePdfBytes(id);
  if (pdfBytes === null) {
    return NextResponse.json({ error: "Certificado no encontrado" }, { status: 404 });
  }

  const responseBody = new ArrayBuffer(pdfBytes.byteLength);
  new Uint8Array(responseBody).set(pdfBytes);

  return new NextResponse(responseBody, {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `inline; filename="pasitos-certificado-${id}.pdf"`,
    },
  });
}
