"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { createSecureFolder, deleteSecureFile, moveSecureFile, uploadSecureFile } from "@/lib/secure-files";

export async function uploadSecureFileAction(formData: FormData) {
  const actor = await requirePermission("UPLOAD_FILE", { resourceType: "secure_file" });
  const file = formData.get("file");
  if (!(file instanceof File)) {
    throw new Error("Archivo invalido.");
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  await uploadSecureFile(
    {
      folderId: String(formData.get("folderId") ?? ""),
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

export async function createSecureFolderAction(formData: FormData) {
  const actor = await requirePermission("CREATE_FOLDER", { resourceType: "secure_folder" });
  await createSecureFolder(
    {
      name: String(formData.get("name") ?? ""),
      description: String(formData.get("description") ?? ""),
    },
    actor,
  );

  revalidatePath("/dashboard/files");
  redirect("/dashboard/files?folderCreated=1");
}

export async function moveSecureFileAction(formData: FormData) {
  const fileId = String(formData.get("fileId") ?? "");
  const actor = await requirePermission("MOVE_SECURE_FILE", { resourceType: "secure_file", resourceId: fileId });
  await moveSecureFile(fileId, String(formData.get("folderId") ?? ""), actor);

  revalidatePath("/dashboard/files");
  redirect("/dashboard/files?moved=1");
}

export async function deleteSecureFileAction(formData: FormData) {
  const fileId = String(formData.get("fileId") ?? "");
  if (formData.get("confirmDelete") !== "on") throw new Error("Confirma la eliminacion del expediente.");
  const actor = await requirePermission("DELETE_SECURE_FILE", { resourceType: "secure_file", resourceId: fileId });
  await deleteSecureFile(fileId, String(formData.get("deleteReason") ?? ""), actor);

  revalidatePath("/dashboard/files");
  redirect("/dashboard/files?deleted=1");
}
