import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/lib/auth";
import { readSecureFilePlaintext } from "@/lib/secure-files";

export async function GET(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const actor = await requirePermission("DOWNLOAD_FILE", { resourceType: "secure_file", resourceId: id });
  const file = await readSecureFilePlaintext(id, actor, "download");
  if (!file) return NextResponse.json({ error: "File not found" }, { status: 404 });

  return new NextResponse(new Uint8Array(file.buffer), {
    headers: {
      "content-type": file.mimeType,
      "content-disposition": `attachment; filename="${encodeURIComponent(file.originalName)}"`,
      "cache-control": "no-store",
    },
  });
}
