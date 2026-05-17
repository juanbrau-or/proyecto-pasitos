"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { signIn, signOut } from "@/auth";
import { requireSession } from "@/lib/auth";
import { createSecureFile, getSecureFileAccess } from "@/lib/storage";
import type { ActionResult, SecureFileRecord, SignedFileAccess } from "@/types/domain";

const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(128),
  next: z.string().startsWith("/").optional(),
});

const secureFileSchema = z.object({
  beneficiaryName: z.string().trim().min(2).max(120),
  fileName: z.string().trim().min(3).max(180).regex(/^[a-zA-Z0-9._ -]+$/),
  content: z.string().trim().min(1).max(25_000),
});

function getString(formData: FormData, key: string): string | undefined {
  const value = formData.get(key);
  return typeof value === "string" ? value : undefined;
}

function errorResult<TData>(error: unknown): ActionResult<TData> {
  return {
    success: false,
    error: error instanceof Error ? error.message : "No fue posible completar la operacion.",
  };
}

function isRedirectError(error: unknown): boolean {
  if (typeof error !== "object" || error === null || !("digest" in error)) {
    return false;
  }

  const digest = (error as { digest: unknown }).digest;
  return typeof digest === "string" && digest.startsWith("NEXT_REDIRECT");
}

export async function loginAction(formData: FormData): Promise<void> {
  const parsed = loginSchema.safeParse({
    email: getString(formData, "email"),
    password: getString(formData, "password"),
    next: getString(formData, "next"),
  });

  if (!parsed.success) {
    redirect("/login?error=invalid");
  }

  try {
    await signIn("credentials", {
      email: parsed.data.email,
      password: parsed.data.password,
      redirectTo: parsed.data.next ?? "/dashboard",
    });
  } catch (error) {
    if (isRedirectError(error)) {
      throw error;
    }
    redirect("/login?error=invalid");
  }
}

export async function logoutAction(): Promise<void> {
  await signOut({ redirectTo: "/login" });
}

export async function createSecureFileMutation(formData: FormData): Promise<ActionResult<SecureFileRecord>> {
  try {
    const parsed = secureFileSchema.parse({
      beneficiaryName: getString(formData, "beneficiaryName"),
      fileName: getString(formData, "fileName"),
      content: getString(formData, "content"),
    });
    const session = await requireSession(["ADMIN", "STAFF", "DIRECTOR"]);
    const file = await createSecureFile(
      {
        beneficiaryName: parsed.beneficiaryName,
        fileName: parsed.fileName,
        mimeType: "text/plain",
        content: parsed.content,
      },
      session,
    );
    revalidatePath("/dashboard/files");
    return { success: true, data: file };
  } catch (error) {
    return errorResult<SecureFileRecord>(error);
  }
}

export async function createSecureFileAction(formData: FormData): Promise<void> {
  await createSecureFileMutation(formData);
}

export async function readSecureFileMutation(formData: FormData): Promise<ActionResult<SignedFileAccess | null>> {
  try {
    const fileId = z.string().trim().min(8).max(128).parse(getString(formData, "fileId"));
    const session = await requireSession(["ADMIN", "STAFF", "DIRECTOR"]);
    const access = await getSecureFileAccess(fileId, session);
    revalidatePath("/dashboard/files");
    return { success: true, data: access };
  } catch (error) {
    return errorResult<SignedFileAccess | null>(error);
  }
}

export async function readSecureFileAction(formData: FormData): Promise<void> {
  await readSecureFileMutation(formData);
}
