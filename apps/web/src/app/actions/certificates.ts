"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/db/prisma";
import {
  generateCertificatePdf,
  getCertificateStorageKey,
  getCertificateVerificationUrl,
} from "@/lib/certificates";
import { uploadPrivateObject } from "@/lib/storage";
import type { ActionResult, CertificateRecord } from "@/types/domain";

const certificateInputSchema = z.object({
  studentName: z.string().trim().min(2, "El nombre del alumno es obligatorio.").max(120),
  course: z.string().trim().min(2, "El curso es obligatorio.").max(160),
});

function mapCertificate(certificate: {
  id: string;
  studentName: string;
  course: string;
  issueDate: Date;
  qrCodeUrl: string;
  pdfBase64: string;
  pdfStorageKey: string | null;
  issuedByUserId: string;
}): CertificateRecord {
  return {
    id: certificate.id,
    studentName: certificate.studentName,
    course: certificate.course,
    issueDate: certificate.issueDate.toISOString(),
    issuedByUserId: certificate.issuedByUserId,
    qrCodeUrl: certificate.qrCodeUrl,
    pdfBase64: certificate.pdfBase64,
    pdfStorageKey: certificate.pdfStorageKey,
  };
}

function errorResult(message: string): ActionResult<CertificateRecord> {
  return { success: false, error: message };
}

export async function issueCertificateAction(input: {
  studentName: string;
  course: string;
}): Promise<ActionResult<CertificateRecord>> {
  const session = await getCurrentSession();
  if (session === null || (session.role !== "ADMIN" && session.role !== "STAFF")) {
    return errorResult("No autorizado. Solo Administracion o Staff pueden emitir certificados.");
  }

  const parsed = certificateInputSchema.safeParse(input);
  if (!parsed.success) {
    return errorResult(parsed.error.issues[0]?.message ?? "Datos de certificado invalidos.");
  }

  try {
    const certificateId = crypto.randomUUID();
    const issueDate = new Date();
    const pdfStorageKey = getCertificateStorageKey(certificateId);
    const qrCodeUrl = getCertificateVerificationUrl(certificateId);
    const pdf = await generateCertificatePdf({
      id: certificateId,
      studentName: parsed.data.studentName,
      course: parsed.data.course,
      issueDate,
    });

    await uploadPrivateObject({
      storageKey: pdfStorageKey,
      body: pdf,
      contentType: "application/pdf",
      metadata: {
        certificateId,
        artifact: "certificate-pdf",
      },
    });

    const certificate = await prisma.$transaction(async (tx) => {
      const createdCertificate = await tx.certificate.create({
        data: {
          id: certificateId,
          studentName: parsed.data.studentName,
          course: parsed.data.course,
          issueDate,
          qrCodeUrl,
          pdfStorageKey,
          issuedByUserId: session.userId,
        },
      });

      await tx.auditLog.create({
        data: {
          userId: session.userId,
          userRole: session.role,
          action: "CREATE_CERTIFICATE",
          resourceId: certificateId,
          status: "SUCCESS",
          timestamp: issueDate,
        },
      });

      return createdCertificate;
    });

    revalidatePath("/dashboard");
    revalidatePath("/dashboard/certificates");
    revalidatePath(`/verify/${certificate.id}`);
    return { success: true, data: mapCertificate(certificate) };
  } catch (error) {
    const message = error instanceof Error ? error.message : "No fue posible emitir el certificado.";
    return errorResult(message);
  }
}
