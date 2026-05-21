"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db/prisma";
import { verifyPassword } from "@/lib/password";
import { createSessionToken, setSessionCookie, clearSessionCookie } from "@/lib/session";
import { isRole } from "@/lib/rbac";
import { recordAudit } from "@/lib/audit";

export async function loginAction(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const next = String(formData.get("next") ?? "/dashboard");

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.active || !isRole(user.role) || !verifyPassword(password, user.passwordHash)) {
    await recordAudit({
      actor: null,
      action: "AUTH_LOGIN",
      resourceType: "auth",
      status: "DENIED",
      detail: `Failed login for ${email || "empty email"}`,
    });
    redirect(`/login?error=1${next ? `&next=${encodeURIComponent(next)}` : ""}`);
  }

  await setSessionCookie(
    createSessionToken({
      userId: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    }),
  );

  await recordAudit({
    actor: { id: user.id, name: user.name, role: user.role },
    action: "AUTH_LOGIN",
    resourceType: "auth",
    status: "SUCCESS",
  });

  redirect(next.startsWith("/") ? next : "/dashboard");
}

export async function logoutAction() {
  await clearSessionCookie();
  redirect("/login");
}
