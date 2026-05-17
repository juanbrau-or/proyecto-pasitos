"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { authenticate, clearSessionCookie, createSessionCookie, requireSession } from "@/lib/auth";
import { generateCertificate } from "@/lib/certs";
import { signDocument } from "@/lib/signatures";
import { createSecureFile, getSecureFileAccess } from "@/lib/storage";
import type { ActionResult, CertificateRecord, InstitutionalDocumentRecord, SecureFileRecord, SignedFileAccess } from "@/types/domain";

const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(128),
  next: z.string().startsWith("/").optional(),
});

const certificateSchema = z.object({
  studentName: z.string().trim().min(2).max(120),
  courseName: z.string().trim().min(2).max(160),
});

const documentSignatureSchema = z.object({
  documentId: z.string().trim().min(8).max(128),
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

export async function loginAction(formData: FormData): Promise<void> {
  const parsed = loginSchema.safeParse({
    email: getString(formData, "email"),
    password: getString(formData, "password"),
    next: getString(formData, "next"),
  });

  if (!parsed.success) {
    redirect("/login?error=invalid");
  }

  const session = await authenticate({ email: parsed.data.email, password: parsed.data.password });

  if (session === null) {
    redirect("/login?error=invalid");
  }

  await createSessionCookie({
    userId: session.userId,
    role: session.role,
    name: session.name,
    email: session.email,
  });
  redirect(parsed.data.next ?? "/dashboard");
}

export async function logoutAction(): Promise<void> {
  await clearSessionCookie();
  redirect("/login");
}

export async function createCertificateMutation(formData: FormData): Promise<ActionResult<CertificateRecord>> {
  try {
    const parsed = certificateSchema.parse({
      studentName: getString(formData, "studentName"),
      courseName: getString(formData, "courseName"),
    });
    const session = await requireSession(["ADMIN", "STAFF"]);
    const headerStore = await headers();
    const host = headerStore.get("host") ?? "localhost:3000";
    const protocol = headerStore.get("x-forwarded-proto") ?? "http";
    const certificate = await generateCertificate(
      {
        studentName: parsed.studentName,
        course: parsed.courseName,
        host: `${protocol}://${host}`,
      },
      session,
    );
    revalidatePath("/dashboard/certificates");
    return { success: true, data: certificate };
  } catch (error) {
    return errorResult<CertificateRecord>(error);
  }
}

export async function createCertificateAction(formData: FormData): Promise<void> {
  await createCertificateMutation(formData);
}

export async function signDocumentMutation(formData: FormData): Promise<ActionResult<InstitutionalDocumentRecord>> {
  try {
    const parsed = documentSignatureSchema.parse({ documentId: getString(formData, "documentId") });
    const session = await requireSession(["DIRECTOR"]);
    const document = await signDocument(parsed.documentId, session);
    if (document === null) {
      return { success: false, error: "Documento no encontrado." };
    }
    revalidatePath("/dashboard/signatures");
    return { success: true, data: document };
  } catch (error) {
    return errorResult<InstitutionalDocumentRecord>(error);
  }
}

export async function signDocumentAction(formData: FormData): Promise<void> {
  await signDocumentMutation(formData);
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
