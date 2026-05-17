import { NextResponse, type NextRequest } from "next/server";
import { verifySessionToken } from "@/lib/session-token";
import type { UserRole } from "@/types/auth";

const routeRoles: Array<{ prefix: string; roles: readonly UserRole[] }> = [
  { prefix: "/dashboard/signatures", roles: ["DIRECTOR"] },
  { prefix: "/dashboard/certificates", roles: ["ADMIN", "STAFF"] },
  { prefix: "/dashboard/files", roles: ["ADMIN", "STAFF", "DIRECTOR"] },
];

export async function middleware(request: NextRequest) {
  const token = request.cookies.get("pasitos_session")?.value;
  const session = await verifySessionToken(token);
  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set("next", request.nextUrl.pathname);

  if (session === null) {
    return NextResponse.redirect(loginUrl);
  }

  const policy = routeRoles.find((route) => request.nextUrl.pathname.startsWith(route.prefix));
  if (policy !== undefined && !policy.roles.includes(session.role)) {
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*"],
};
