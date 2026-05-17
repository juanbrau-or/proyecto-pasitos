"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { authenticate, clearSessionCookie, createSessionCookie, requireSession } from "@/lib/auth";
import { generateCertificate } from "@/lib/certs";
import { signDocument } from "@/lib/signatures";
import { createSecureFile, readSecureFile } from "@/lib/storage";

function getRequiredString(formData: FormData, key: string): string {
  const value = formData.get(key);
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`El campo ${key} es obligatorio.`);
  }
  return value.trim();
}

export async function loginAction(formData: FormData): Promise<void> {
  const email = getRequiredString(formData, "email");
  const password = getRequiredString(formData, "password");
  const next = formData.get("next");
  const destination = typeof next === "string" && next.startsWith("/") ? next : "/dashboard";
  const session = await authenticate({ email, password });

  if (session === null) {
    redirect("/login?error=invalid");
  }

  await createSessionCookie({
    userId: session.userId,
    role: session.role,
    name: session.name,
    email: session.email,
  });
  redirect(destination);
}

export async function logoutAction(): Promise<void> {
  await clearSessionCookie();
  redirect("/login");
}

export async function createCertificateAction(formData: FormData): Promise<void> {
  const session = await requireSession(["ADMIN", "STAFF"]);
  const headerStore = await headers();
  const host = headerStore.get("host") ?? "localhost:3000";
  const protocol = headerStore.get("x-forwarded-proto") ?? "http";
  await generateCertificate(
    {
      studentName: getRequiredString(formData, "studentName"),
      courseName: getRequiredString(formData, "courseName"),
      host: `${protocol}://${host}`,
    },
    session,
  );
  revalidatePath("/dashboard/certificates");
  redirect("/dashboard/certificates");
}

export async function signDocumentAction(formData: FormData): Promise<void> {
  const session = await requireSession(["DIRECTOR"]);
  await signDocument(getRequiredString(formData, "documentId"), session);
  revalidatePath("/dashboard/signatures");
}

export async function createSecureFileAction(formData: FormData): Promise<void> {
  const session = await requireSession(["ADMIN", "STAFF", "DIRECTOR"]);
  await createSecureFile(
    {
      beneficiaryName: getRequiredString(formData, "beneficiaryName"),
      fileName: getRequiredString(formData, "fileName"),
      mimeType: "text/plain",
      content: getRequiredString(formData, "content"),
    },
    session,
  );
  revalidatePath("/dashboard/files");
}

export async function readSecureFileAction(formData: FormData): Promise<void> {
  const session = await requireSession(["ADMIN", "STAFF", "DIRECTOR"]);
  const fileId = getRequiredString(formData, "fileId");
  await readSecureFile(fileId, session);
  revalidatePath("/dashboard/files");
}
