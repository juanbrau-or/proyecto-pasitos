import { CheckCircle2, Clock3, FileSignature, ShieldCheck } from "lucide-react";
import { CopyHashButton } from "@/components/features/signatures/copy-hash-button";
import { SignDocumentButton } from "@/components/features/signatures/sign-document-button";
import { requireSession } from "@/lib/auth";
import { documentsRepository } from "@/lib/db/repositories";
import type { InstitutionalDocumentRecord } from "@/types/domain";

function StatusBadge({ status }: Readonly<{ status: "PENDING" | "SIGNED" }>) {
  if (status === "SIGNED") {
    return (
      <span className="inline-flex items-center gap-2 rounded-md bg-emerald-50 px-3 py-1.5 text-sm font-medium text-emerald-800">
        <CheckCircle2 className="h-4 w-4" />
        Firmado
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-2 rounded-md bg-amber-50 px-3 py-1.5 text-sm font-medium text-amber-800">
      <Clock3 className="h-4 w-4" />
      Pendiente
    </span>
  );
}

function PendingDocumentCard({ document }: Readonly<{ document: InstitutionalDocumentRecord }>) {
  return (
    <article className="rounded-lg border border-stone-200 bg-white p-5 shadow-sm">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="max-w-3xl">
          <div className="flex flex-wrap items-center gap-2">
            <FileSignature className="h-5 w-5 text-emerald-800" />
            <h3 className="text-lg font-semibold">{document.title}</h3>
            <StatusBadge status={document.status} />
          </div>
          <p className="mt-3 text-sm leading-6 text-stone-600">{document.content}</p>
          <div className="mt-4 rounded-md bg-stone-100 p-3">
            <p className="text-xs font-semibold uppercase text-stone-500">Hash de contenido actual</p>
            <p className="mt-1 break-all font-mono text-xs text-stone-700">{document.contentHash}</p>
          </div>
        </div>
        <SignDocumentButton documentId={document.id} />
      </div>
    </article>
  );
}

function SignedDocumentCard({ document }: Readonly<{ document: InstitutionalDocumentRecord }>) {
  const signatureHash = document.signatureHash ?? "";
  const truncatedHash =
    signatureHash.length > 28 ? `${signatureHash.slice(0, 18)}...${signatureHash.slice(-10)}` : signatureHash;

  return (
    <article className="rounded-lg border border-stone-200 bg-white p-5 shadow-sm">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="max-w-3xl">
          <div className="flex flex-wrap items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-800" />
            <h3 className="text-lg font-semibold">{document.title}</h3>
            <StatusBadge status={document.status} />
          </div>
          <p className="mt-3 text-sm leading-6 text-stone-600">{document.content}</p>
          <div className="mt-4 rounded-md bg-stone-100 p-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase text-stone-500">Recibo criptografico SHA-256</p>
                <p className="mt-1 break-all font-mono text-xs text-stone-700">{truncatedHash}</p>
              </div>
              {signatureHash !== "" ? <CopyHashButton hash={signatureHash} /> : null}
            </div>
            <p className="mt-2 text-xs text-stone-500">
              Firmado el {document.signedAt === null ? "" : new Date(document.signedAt).toLocaleString("es-MX")}
            </p>
            <p className="mt-1 break-all font-mono text-xs text-stone-500">
              Director: {document.signedByDirectorId ?? "Sin registro"}
            </p>
          </div>
        </div>
      </div>
    </article>
  );
}

export default async function SignaturesPage() {
  await requireSession(["DIRECTOR"]);
  const documents = (await documentsRepository.findMany()).toReversed();
  const pendingDocuments = documents.filter((document) => document.status === "PENDING");
  const signedDocuments = documents.filter((document) => document.status === "SIGNED");

  return (
    <section className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">Firma electronica criptografica</h1>
        <p className="mt-1 max-w-3xl text-sm text-stone-600">
          La firma combina documento, contenido, directora, timestamp exacto y secreto del sistema para generar un
          recibo SHA-256 inmutable.
        </p>
      </div>

      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">Pendientes de Firma</h2>
            <p className="text-sm text-stone-500">Documentos disponibles para aprobacion directiva.</p>
          </div>
          <span className="rounded-md bg-amber-50 px-3 py-1.5 text-sm font-semibold text-amber-800">
            {pendingDocuments.length}
          </span>
        </div>
        {pendingDocuments.length === 0 ? (
          <div className="rounded-lg border border-stone-200 bg-white p-6 text-sm text-stone-500 shadow-sm">
            No hay documentos pendientes de firma.
          </div>
        ) : (
          <div className="grid gap-4">
            {pendingDocuments.map((document) => (
              <PendingDocumentCard key={document.id} document={document} />
            ))}
          </div>
        )}
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">Historial de Documentos Firmados</h2>
            <p className="text-sm text-stone-500">Recibos criptograficos emitidos por Direccion.</p>
          </div>
          <span className="rounded-md bg-emerald-50 px-3 py-1.5 text-sm font-semibold text-emerald-800">
            {signedDocuments.length}
          </span>
        </div>
        {signedDocuments.length === 0 ? (
          <div className="rounded-lg border border-stone-200 bg-white p-6 text-sm text-stone-500 shadow-sm">
            Aun no hay documentos firmados.
          </div>
        ) : (
          <div className="grid gap-4">
            {signedDocuments.map((document) => (
              <SignedDocumentCard key={document.id} document={document} />
            ))}
          </div>
        )}
      </section>
    </section>
  );
}
