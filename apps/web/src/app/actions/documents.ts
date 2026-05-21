"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createDocument, rejectDocument, signDocument } from "@/lib/documents";
import { requirePermission } from "@/lib/auth";
import type { DocumentStatus } from "@/types/domain";

export async function createDocumentAction(formData: FormData) {
  const actor = await requirePermission("CREATE_DOCUMENT", { resourceType: "document" });
  const status = String(formData.get("status") ?? "PENDING_SIGNATURE") === "DRAFT" ? "DRAFT" : "PENDING_SIGNATURE";
  await createDocument(
    {
      title: String(formData.get("title") ?? ""),
      content: String(formData.get("content") ?? ""),
      status: status as DocumentStatus,
    },
    actor,
  );

  revalidatePath("/dashboard/documents");
  redirect("/dashboard/documents?created=1");
}

export async function signDocumentAction(formData: FormData) {
  const actor = await requirePermission("SIGN_DOCUMENT", { resourceType: "document", resourceId: String(formData.get("documentId") ?? "") });
  await signDocument(String(formData.get("documentId") ?? ""), actor);
  revalidatePath("/dashboard/documents");
  redirect("/dashboard/documents?signed=1");
}

export async function rejectDocumentAction(formData: FormData) {
  const actor = await requirePermission("SIGN_DOCUMENT", { resourceType: "document", resourceId: String(formData.get("documentId") ?? "") });
  await rejectDocument(String(formData.get("documentId") ?? ""), String(formData.get("reason") ?? ""), actor);
  revalidatePath("/dashboard/documents");
  redirect("/dashboard/documents?rejected=1");
}
