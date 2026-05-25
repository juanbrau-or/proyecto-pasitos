"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  deleteCertificate,
  issueBatchCertificates,
  issueCertificate,
  parseDateInput,
  parseOptionalDateInput,
  revokeCertificate,
  signPendingCertificates,
} from "@/lib/certificates";
import { requirePermission } from "@/lib/auth";

export async function issueCertificateAction(formData: FormData) {
  const actor = await requirePermission("ISSUE_CERTIFICATE", { resourceType: "certificate" });
  const certificate = await issueCertificate(
    {
      studentName: String(formData.get("studentName") ?? ""),
      course: String(formData.get("course") ?? ""),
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
  const names = String(formData.get("names") ?? "")
    .split(/\r?\n/g)
    .map((name) => name.trim())
    .filter(Boolean);

  const certificates = await issueBatchCertificates(
    {
      course: String(formData.get("course") ?? ""),
      issueDate: parseDateInput(formData.get("issueDate")),
      expiresAt: parseOptionalDateInput(formData.get("expiresAt")),
      names,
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

  revalidatePath("/dashboard/certificates");
  redirect(`/dashboard/certificates?signed=${result.signed}&failed=${result.failed}`);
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
