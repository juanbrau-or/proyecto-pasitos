"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import {
  createSecureFolder,
  deleteSecureFile,
  deleteSecureFolder,
  moveSecureFile,
  moveSecureFolder,
  renameSecureFolder,
  uploadSecureFile,
} from "@/lib/secure-files";

function filesRedirect(params: Record<string, string | null | undefined>): never {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) query.set(key, value);
  }
  redirect(`/dashboard/files${query.size > 0 ? `?${query.toString()}` : ""}`);
}

export async function uploadSecureFileAction(formData: FormData) {
  const actor = await requirePermission("UPLOAD_FILE", { resourceType: "secure_file" });
  const file = formData.get("file");
  if (!(file instanceof File)) {
    throw new Error("Archivo inválido.");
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
  filesRedirect({ uploaded: "1", folder: String(formData.get("folderId") ?? "") });
}

export async function createSecureFolderAction(formData: FormData) {
  const actor = await requirePermission("CREATE_FOLDER", { resourceType: "secure_folder" });
  const currentFolderId = String(formData.get("currentFolderId") ?? "");
  await createSecureFolder(
    {
      name: String(formData.get("name") ?? ""),
      description: String(formData.get("description") ?? ""),
      parentId: currentFolderId,
    },
    actor,
  );

  revalidatePath("/dashboard/files");
  filesRedirect({ folderCreated: "1", folder: currentFolderId });
}

export async function renameSecureFolderAction(formData: FormData) {
  const folderId = String(formData.get("folderId") ?? "");
  const actor = await requirePermission("RENAME_FOLDER", { resourceType: "secure_folder", resourceId: folderId });
  await renameSecureFolder(folderId, String(formData.get("name") ?? ""), actor);

  revalidatePath("/dashboard/files");
  filesRedirect({ folderRenamed: "1", folder: String(formData.get("currentFolderId") ?? "") });
}

export async function moveSecureFolderAction(formData: FormData) {
  const folderId = String(formData.get("folderId") ?? "");
  const actor = await requirePermission("MOVE_FOLDER", { resourceType: "secure_folder", resourceId: folderId });
  await moveSecureFolder(folderId, String(formData.get("parentId") ?? ""), actor);

  revalidatePath("/dashboard/files");
  filesRedirect({ folderMoved: "1", folder: String(formData.get("currentFolderId") ?? "") });
}

export async function deleteSecureFolderAction(formData: FormData) {
  const folderId = String(formData.get("folderId") ?? "");
  if (formData.get("confirmDeleteFolder") !== "on") throw new Error("Confirma la eliminación de la carpeta.");
  const actor = await requirePermission("DELETE_FOLDER", { resourceType: "secure_folder", resourceId: folderId });
  await deleteSecureFolder(folderId, actor);

  revalidatePath("/dashboard/files");
  filesRedirect({ folderDeleted: "1", folder: String(formData.get("currentFolderId") ?? "") });
}

export async function moveSecureFileAction(formData: FormData) {
  const fileId = String(formData.get("fileId") ?? "");
  const actor = await requirePermission("MOVE_SECURE_FILE", { resourceType: "secure_file", resourceId: fileId });
  await moveSecureFile(fileId, String(formData.get("folderId") ?? ""), actor);

  revalidatePath("/dashboard/files");
  filesRedirect({ moved: "1", folder: String(formData.get("currentFolderId") ?? "") });
}

export async function deleteSecureFileAction(formData: FormData) {
  const fileId = String(formData.get("fileId") ?? "");
  if (formData.get("confirmDelete") !== "on") throw new Error("Confirma la eliminación del expediente.");
  const actor = await requirePermission("DELETE_SECURE_FILE", { resourceType: "secure_file", resourceId: fileId });
  await deleteSecureFile(fileId, String(formData.get("deleteReason") ?? ""), actor);

  revalidatePath("/dashboard/files");
  filesRedirect({ deleted: "1", folder: String(formData.get("currentFolderId") ?? "") });
}
