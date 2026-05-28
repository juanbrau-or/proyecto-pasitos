"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  deleteCertificate,
  issueBatchCertificates,
  issueCertificate,
  parseDateInput,
  parseOptionalDateInput,
  rejectCertificate,
  revokeCertificate,
  signPendingCertificates,
} from "@/lib/certificates";
import { requirePermission } from "@/lib/auth";
import { parseCertificateCsv, parseManualCertificateEntries, summarizeBatchErrors } from "@/lib/certificate-batch";

function isCsvFile(value: FormDataEntryValue | null): value is File {
  return typeof File !== "undefined" && value instanceof File && value.size > 0;
}

export async function issueCertificateAction(formData: FormData) {
  const actor = await requirePermission("ISSUE_CERTIFICATE", { resourceType: "certificate" });
  const certificate = await issueCertificate(
    {
      studentName: String(formData.get("studentName") ?? ""),
      course: String(formData.get("course") ?? ""),
      grade: String(formData.get("grade") ?? ""),
      issueDate: parseDateInput(formData.get("issueDate")),
      expiresAt: parseOptionalDateInput(formData.get("expiresAt")),
      observations: String(formData.get("observations") ?? ""),
    },
    actor,
  );

  revalidatePath("/dashboard/certificates");
  redirect(`/dashboard/certificates?created=${certificate.id}&status=${certificate.status}`);
}

export async function issueBatchCertificatesAction(formData: FormData) {
  const actor = await requirePermission("ISSUE_CERTIFICATE_BATCH", { resourceType: "certificate" });
  const csvFile = formData.get("csvFile");
  const batchMode = String(formData.get("batchMode") ?? "manual");
  if (batchMode === "csv" && !isCsvFile(csvFile)) {
    throw new Error("Selecciona un archivo CSV.");
  }
  if (isCsvFile(csvFile) && !csvFile.name.toLowerCase().endsWith(".csv")) {
    throw new Error("El archivo debe tener extension .csv.");
  }
  const parsed = isCsvFile(csvFile)
    ? parseCertificateCsv(await csvFile.text())
    : parseManualCertificateEntries(String(formData.get("manualEntries") ?? ""));

  if (parsed.errors.length > 0) {
    throw new Error(summarizeBatchErrors(parsed.errors));
  }

  const certificates = await issueBatchCertificates(
    {
      course: String(formData.get("course") ?? ""),
      issueDate: parseDateInput(formData.get("issueDate")),
      expiresAt: parseOptionalDateInput(formData.get("expiresAt")),
      students: parsed.students,
    },
    actor,
  );

  revalidatePath("/dashboard/certificates");
  redirect(`/dashboard/certificates?batch=${certificates.length}`);
}

export async function signCertificatesAction(formData: FormData) {
  const actor = await requirePermission("SIGN_CERTIFICATE", { resourceType: "certificate" });
  const certificateIds = formData.getAll("certificateIds").map((id) => String(id));
  const result = await signPendingCertificates(certificateIds, actor);
  const signErrors = result.errors.length > 0 ? `&signErrors=${encodeURIComponent(JSON.stringify(result.errors.slice(0, 8)))}` : "";

  revalidatePath("/dashboard/certificates");
  redirect(`/dashboard/certificates?signed=${result.signed}&failed=${result.failed}${signErrors}`);
}

export async function rejectCertificateAction(formData: FormData) {
  const certificateId = String(formData.get("certificateId") ?? "");
  const actor = await requirePermission("REJECT_CERTIFICATE", { resourceType: "certificate", resourceId: certificateId });
  await rejectCertificate(certificateId, String(formData.get("rejectionReason") ?? ""), actor);

  revalidatePath("/dashboard/certificates");
  redirect(`/dashboard/certificates?rejected=1`);
}

export async function revokeCertificateAction(formData: FormData) {
  const certificateId = String(formData.get("certificateId") ?? "");
  const actor = await requirePermission("REVOKE_CERTIFICATE", { resourceType: "certificate", resourceId: certificateId });
  await revokeCertificate(certificateId, String(formData.get("revocationReason") ?? ""), actor);

  revalidatePath("/dashboard/certificates");
  redirect(`/dashboard/certificates?revoked=1`);
}

export async function deleteCertificateAction(formData: FormData) {
  const certificateId = String(formData.get("certificateId") ?? "");
  if (formData.get("confirmDelete") !== "on") throw new Error("Confirma la eliminacion del certificado.");
  const actor = await requirePermission("DELETE_CERTIFICATE", { resourceType: "certificate", resourceId: certificateId });
  await deleteCertificate(certificateId, actor);

  revalidatePath("/dashboard/certificates");
  redirect(`/dashboard/certificates?deleted=1`);
}
