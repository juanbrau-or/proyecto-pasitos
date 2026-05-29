import { NextResponse, type NextRequest } from "next/server";
import { ensureCertificatePdf } from "@/lib/certificates";
import { prisma } from "@/lib/db/prisma";
import { recordAudit } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth";

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const disposition = request.nextUrl.searchParams.get("disposition") === "inline" ? "inline" : "attachment";
  const certificate = await prisma.certificate.findUnique({ where: { id } });
  if (!certificate || certificate.deletedAt) {
    return NextResponse.json({ error: "Certificate not found" }, { status: 404 });
  }
  if (certificate.status === "PENDING_SIGNATURE") {
    return NextResponse.json({ error: "Certificate pending signature" }, { status: 409 });
  }
  if (certificate.status === "REJECTED" || certificate.rejectedAt) {
    return NextResponse.json({ error: "Certificate rejected" }, { status: 409 });
  }
  if (certificate.status === "REVOKED" || certificate.revokedAt) {
    return NextResponse.json({ error: "Certificate revoked" }, { status: 410 });
  }

  const pdf = await ensureCertificatePdf(id);
  if (!pdf) return NextResponse.json({ error: "PDF not available" }, { status: 404 });

  const actor = await getCurrentUser();
  await recordAudit({
    actor,
    action: disposition === "inline" ? "CERTIFICATE_PDF_INLINE_VIEW" : "CERTIFICATE_PDF_DOWNLOAD",
    resourceType: "certificate",
    resourceId: id,
    status: "SUCCESS",
    detail: actor
      ? `Authenticated PDF ${disposition}`
      : `Public PDF ${disposition} from verification flow`,
  });

  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `${disposition}; filename="pasitos-certificado-${id}.pdf"`,
      "x-content-type-options": "nosniff",
      "cache-control": "private, max-age=60",
    },
  });
}
