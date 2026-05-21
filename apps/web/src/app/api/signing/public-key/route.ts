import { NextResponse } from "next/server";
import { getInstitutionalPublicKey } from "@/lib/signing-service";

export async function GET() {
  const publicKey = await getInstitutionalPublicKey();
  return NextResponse.json({ publicKey });
}
