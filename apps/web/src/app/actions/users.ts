"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";
import { prisma } from "@/lib/db/prisma";
import { randomId } from "@/lib/hash";
import { hashPassword } from "@/lib/password";
import type { Role } from "@/lib/rbac";

const assignableRoles: Role[] = ["ADMIN", "STAFF", "LECTOR"];

function normalizeText(value: FormDataEntryValue | null): string {
  return String(value ?? "").trim();
}

function normalizeEmail(value: FormDataEntryValue | null): string {
  return normalizeText(value).toLowerCase();
}

function isAssignableRole(value: string): value is Role {
  return assignableRoles.includes(value as Role);
}

function redirectToUsers(params: Record<string, string>): never {
  const query = new URLSearchParams(params);
  redirect(`/dashboard/users?${query.toString()}`);
}

function emailLooksValid(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export async function createUserAction(formData: FormData) {
  const actor = await requirePermission("MANAGE_USERS", { resourceType: "user", detail: "Create user" });
  const name = normalizeText(formData.get("name"));
  const email = normalizeEmail(formData.get("email"));
  const role = normalizeText(formData.get("role"));
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");
  const active = formData.get("active") === "on";

  if (!name || !email || !role || !password || !confirmPassword) {
    await recordAudit({
      actor,
      action: "CREATE_USER",
      resourceType: "user",
      status: "ERROR",
      detail: "Missing required fields",
    });
    redirectToUsers({ error: "missing-fields" });
  }

  if (!emailLooksValid(email)) {
    await recordAudit({
      actor,
      action: "CREATE_USER",
      resourceType: "user",
      status: "ERROR",
      detail: `Invalid email for ${email}`,
    });
    redirectToUsers({ error: "invalid-email" });
  }

  if (!isAssignableRole(role)) {
    await recordAudit({
      actor,
      action: "CREATE_USER",
      resourceType: "user",
      status: "DENIED",
      detail: `Invalid role assignment: ${role}`,
    });
    redirectToUsers({ error: "invalid-role" });
  }

  if (password.length < 8) {
    await recordAudit({
      actor,
      action: "CREATE_USER",
      resourceType: "user",
      status: "ERROR",
      detail: `Temporary password too short for ${email}`,
    });
    redirectToUsers({ error: "password-short" });
  }

  if (password !== confirmPassword) {
    await recordAudit({
      actor,
      action: "CREATE_USER",
      resourceType: "user",
      status: "ERROR",
      detail: `Password confirmation mismatch for ${email}`,
    });
    redirectToUsers({ error: "password-mismatch" });
  }

  const existing = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });
  if (existing) {
    await recordAudit({
      actor,
      action: "CREATE_USER",
      resourceType: "user",
      resourceId: existing.id,
      status: "ERROR",
      detail: `Duplicate email: ${email}`,
    });
    redirectToUsers({ error: "duplicate-email" });
  }

  const user = await prisma.user.create({
    data: {
      id: randomId("user"),
      name,
      email,
      passwordHash: hashPassword(password),
      role,
      active,
    },
    select: { id: true },
  });

  await recordAudit({
    actor,
    action: "CREATE_USER",
    resourceType: "user",
    resourceId: user.id,
    status: "SUCCESS",
    detail: `Created ${role} user ${email}`,
  });

  revalidatePath("/dashboard/users");
  redirectToUsers({ created: user.id });
}

export async function updateUserRoleAction(formData: FormData) {
  const actor = await requirePermission("MANAGE_USERS", { resourceType: "user", detail: "Change user role" });
  const userId = normalizeText(formData.get("userId"));
  const role = normalizeText(formData.get("role"));
  const confirmed = formData.get("confirmRoleChange") === "on";

  if (!confirmed) {
    await recordAudit({
      actor,
      action: "UPDATE_USER_ROLE",
      resourceType: "user",
      resourceId: userId || null,
      status: "DENIED",
      detail: "Role change not confirmed",
    });
    redirectToUsers({ error: "role-confirmation" });
  }

  if (!isAssignableRole(role)) {
    await recordAudit({
      actor,
      action: "UPDATE_USER_ROLE",
      resourceType: "user",
      resourceId: userId || null,
      status: "DENIED",
      detail: `Invalid role assignment: ${role}`,
    });
    redirectToUsers({ error: "invalid-role" });
  }

  const target = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, role: true, active: true },
  });
  if (!target) {
    await recordAudit({
      actor,
      action: "UPDATE_USER_ROLE",
      resourceType: "user",
      resourceId: userId || null,
      status: "ERROR",
      detail: "User not found",
    });
    redirectToUsers({ error: "not-found" });
  }

  if (target.role === role) redirectToUsers({ updated: target.id });

  if (target.active && target.role === "ADMIN" && role !== "ADMIN") {
    const remainingAdmins = await prisma.user.count({
      where: {
        role: "ADMIN",
        active: true,
        id: { not: target.id },
      },
    });
    if (remainingAdmins === 0) {
      await recordAudit({
        actor,
        action: "UPDATE_USER_ROLE",
        resourceType: "user",
        resourceId: target.id,
        status: "DENIED",
        detail: "Attempted to remove the last active admin role",
      });
      redirectToUsers({ error: "last-admin" });
    }
  }

  await prisma.user.update({
    where: { id: target.id },
    data: { role },
  });

  await recordAudit({
    actor,
    action: "UPDATE_USER_ROLE",
    resourceType: "user",
    resourceId: target.id,
    status: "SUCCESS",
    detail: `Changed ${target.email} from ${target.role} to ${role}`,
  });

  revalidatePath("/dashboard/users");
  redirectToUsers({ updated: target.id });
}

export async function setUserActiveAction(formData: FormData) {
  const actor = await requirePermission("MANAGE_USERS", { resourceType: "user", detail: "Change user active status" });
  const userId = normalizeText(formData.get("userId"));
  const active = normalizeText(formData.get("active")) === "true";

  const target = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, role: true, active: true },
  });
  if (!target) {
    await recordAudit({
      actor,
      action: active ? "ENABLE_USER" : "DISABLE_USER",
      resourceType: "user",
      resourceId: userId || null,
      status: "ERROR",
      detail: "User not found",
    });
    redirectToUsers({ error: "not-found" });
  }

  if (!active && target.id === actor.id) {
    await recordAudit({
      actor,
      action: "DISABLE_USER",
      resourceType: "user",
      resourceId: target.id,
      status: "DENIED",
      detail: "Admin attempted to disable own account",
    });
    redirectToUsers({ error: "self-disable" });
  }

  if (!active && target.role === "ADMIN") {
    const remainingAdmins = await prisma.user.count({
      where: {
        role: "ADMIN",
        active: true,
        id: { not: target.id },
      },
    });
    if (remainingAdmins === 0) {
      await recordAudit({
        actor,
        action: "DISABLE_USER",
        resourceType: "user",
        resourceId: target.id,
        status: "DENIED",
        detail: "Attempted to disable the last active admin",
      });
      redirectToUsers({ error: "last-admin" });
    }
  }

  await prisma.user.update({
    where: { id: target.id },
    data: { active },
  });

  await recordAudit({
    actor,
    action: active ? "ENABLE_USER" : "DISABLE_USER",
    resourceType: "user",
    resourceId: target.id,
    status: "SUCCESS",
    detail: `${active ? "Enabled" : "Disabled"} ${target.email}`,
  });

  revalidatePath("/dashboard/users");
  redirectToUsers({ updated: target.id });
}
