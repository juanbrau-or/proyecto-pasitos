"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { uploadSecureFile } from "@/lib/secure-files";

export async function uploadSecureFileAction(formData: FormData) {
  const actor = await requirePermission("UPLOAD_FILE", { resourceType: "secure_file" });
  const file = formData.get("file");
  if (!(file instanceof File)) {
    throw new Error("Archivo invalido.");
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  await uploadSecureFile(
    {
      subjectName: String(formData.get("subjectName") ?? ""),
      description: String(formData.get("description") ?? ""),
      originalName: file.name,
      mimeType: file.type || "application/octet-stream",
      buffer,
    },
    actor,
  );

  revalidatePath("/dashboard/files");
  redirect("/dashboard/files?uploaded=1");
}
