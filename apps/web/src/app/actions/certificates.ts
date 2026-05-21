"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { issueBatchCertificates, issueCertificate, parseDateInput, parseOptionalDateInput } from "@/lib/certificates";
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
  redirect(`/dashboard/certificates?created=${certificate.id}`);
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
