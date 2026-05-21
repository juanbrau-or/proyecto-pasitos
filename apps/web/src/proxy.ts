import { NextResponse, type NextRequest } from "next/server";
import { can, permissionForPath } from "@/lib/rbac";
import { AUTH_COOKIE, verifySessionTokenEdge } from "@/lib/session-edge";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const session = await verifySessionTokenEdge(request.cookies.get(AUTH_COOKIE)?.value);

  if (pathname === "/login" && session) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  if (pathname.startsWith("/dashboard")) {
    if (!session) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("next", pathname);
      return NextResponse.redirect(loginUrl);
    }

    const permission = permissionForPath(pathname);
    if (permission && !can(session.role, permission)) {
      return NextResponse.redirect(new URL("/dashboard?denied=1", request.url));
    }
  }

  if (pathname.startsWith("/api/secure-files")) {
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const required = pathname.endsWith("/download") ? "DOWNLOAD_FILE" : "PREVIEW_FILE";
    if (!can(session.role, required)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/login", "/dashboard/:path*", "/api/secure-files/:path*"],
};
