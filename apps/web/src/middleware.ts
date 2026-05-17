import { NextResponse } from "next/server";
import NextAuth from "next-auth";
import { authRuntimeConfig } from "@/auth.config";
import type { UserRole } from "@/types/auth";

const routeRoles: Array<{ prefix: string; roles: readonly UserRole[] }> = [
  { prefix: "/dashboard/analytics", roles: ["ADMIN", "DIRECTOR"] },
  { prefix: "/dashboard/signatures", roles: ["DIRECTOR"] },
  { prefix: "/dashboard/certificates", roles: ["ADMIN", "STAFF"] },
  { prefix: "/dashboard/files", roles: ["ADMIN", "STAFF", "DIRECTOR"] },
];

const { auth } = NextAuth(authRuntimeConfig);

export default auth((request) => {
  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set("next", request.nextUrl.pathname);

  if (request.auth?.user === undefined) {
    return NextResponse.redirect(loginUrl);
  }

  const policy = routeRoles.find((route) => request.nextUrl.pathname.startsWith(route.prefix));
  if (policy !== undefined && !policy.roles.includes(request.auth.user.role)) {
    const deniedUrl = new URL("/dashboard", request.url);
    deniedUrl.searchParams.set("access", "denied");
    return NextResponse.redirect(deniedUrl);
  }

  return NextResponse.next();
});

export const config = {
  matcher: ["/dashboard/:path*"],
};
