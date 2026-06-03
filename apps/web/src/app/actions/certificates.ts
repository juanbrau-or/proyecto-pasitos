"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  BatchCertificateValidationError,
  deleteCertificate,
  DuplicateCertificateError,
  issueBatchCertificates,
  issueCertificate,
  rejectCertificate,
  revokeCertificate,
  signPendingCertificates,
} from "@/lib/certificates";
import { requirePermission } from "@/lib/auth";
import { parseCertificateCsv, parseManualCertificateEntries } from "@/lib/certificate-batch";

export interface CertificateActionState {
  message: string;
  errors: string[];
  warnings?: string[];
}

function isCsvFile(value: FormDataEntryValue | null): value is File {
  return typeof File !== "undefined" && value instanceof File && value.size > 0;
}

function errorState(message: string, errors: string[] = [message], warnings: string[] = []): CertificateActionState {
  return { message, errors, warnings };
}

function formatBatchError(error: { row: number; message: string }): string {
  return error.row > 0 ? `Fila ${error.row}: ${error.message}` : error.message;
}

export async function issueCertificateAction(_state: CertificateActionState, formData: FormData): Promise<CertificateActionState> {
  const actor = await requirePermission("ISSUE_CERTIFICATE", { resourceType: "certificate" });
  let certificate: Awaited<ReturnType<typeof issueCertificate>>;
  try {
    certificate = await issueCertificate(
      {
        firstName: String(formData.get("firstName") ?? ""),
        lastName: String(formData.get("lastName") ?? ""),
        birthDate: String(formData.get("birthDate") ?? ""),
        curp: String(formData.get("curp") ?? ""),
        email: String(formData.get("email") ?? ""),
        course: String(formData.get("course") ?? ""),
        courseStartDate: String(formData.get("courseStartDate") ?? ""),
        courseEndDate: null,
        expiresAt: String(formData.get("expiresAt") ?? ""),
        grade: String(formData.get("grade") ?? ""),
        result: String(formData.get("result") ?? ""),
        observations: String(formData.get("observations") ?? ""),
      },
      actor,
    );
  } catch (error) {
    if (error instanceof DuplicateCertificateError) {
      return errorState("Ya existe un certificado vigente o pendiente para esta persona en este curso.");
    }
    if (error instanceof Error) return errorState(error.message);
    return errorState("No fue posible emitir el certificado.");
  }

  revalidatePath("/dashboard/certificates");
  redirect(`/dashboard/certificates?created=${certificate.id}&status=${certificate.status}`);
}

export async function issueBatchCertificatesAction(_state: CertificateActionState, formData: FormData): Promise<CertificateActionState> {
  const actor = await requirePermission("ISSUE_CERTIFICATE_BATCH", { resourceType: "certificate" });
  const csvFile = formData.get("csvFile");
  const batchMode = String(formData.get("batchMode") ?? "manual");
  if (batchMode === "csv" && !isCsvFile(csvFile)) {
    return errorState("Selecciona un archivo CSV.");
  }
  if (isCsvFile(csvFile) && !csvFile.name.toLowerCase().endsWith(".csv")) {
    return errorState("El archivo debe tener extensión .csv.");
  }
  const parsed = isCsvFile(csvFile)
    ? parseCertificateCsv(await csvFile.text())
    : parseManualCertificateEntries(String(formData.get("manualEntries") ?? ""));

  if (parsed.errors.length > 0) {
    return {
      message: "No fue posible emitir el lote. Corrige los siguientes errores:",
      errors: parsed.errors.map(formatBatchError),
      warnings: parsed.warnings.map(formatBatchError),
    };
  }

  let certificates: Awaited<ReturnType<typeof issueBatchCertificates>>;
  try {
    certificates = await issueBatchCertificates(
      {
        students: parsed.students,
      },
      actor,
    );
  } catch (error) {
    if (error instanceof BatchCertificateValidationError) {
      return {
        message: "No fue posible emitir el lote. Corrige los siguientes errores:",
        errors: error.errors.map(formatBatchError),
        warnings: parsed.warnings.map(formatBatchError),
      };
    }
    if (error instanceof DuplicateCertificateError) {
      return errorState("No fue posible emitir el lote. Hay certificados duplicados vigentes o pendientes.");
    }
    if (error instanceof Error) {
      return errorState(error.message);
    }
    return errorState("No fue posible emitir el lote.");
  }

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
  if (formData.get("confirmDelete") !== "on") throw new Error("Confirma la eliminación del certificado.");
  const actor = await requirePermission("DELETE_CERTIFICATE", { resourceType: "certificate", resourceId: certificateId });
  await deleteCertificate(certificateId, actor);

  revalidatePath("/dashboard/certificates");
  redirect(`/dashboard/certificates?deleted=1`);
}
