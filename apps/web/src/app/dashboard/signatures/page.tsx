import { CheckCircle2, FileSignature } from "lucide-react";
import { signDocumentAction } from "@/app/actions";
import { requireSession } from "@/lib/auth";
import { documentsRepository } from "@/lib/db/repositories";

export default async function SignaturesPage() {
  await requireSession(["DIRECTOR"]);
  const documents = (await documentsRepository.findMany()).toReversed();

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Firma electronica</h1>
        <p className="mt-1 text-sm text-stone-600">
          El hash SHA-256 se calcula con contenido, directora firmante y timestamp de firma.
        </p>
      </div>
      <div className="grid gap-4">
        {documents.map((document) => (
          <article key={document.id} className="rounded-lg border border-stone-200 bg-white p-5 shadow-sm">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div className="max-w-3xl">
                <div className="flex items-center gap-2">
                  <FileSignature className="h-5 w-5 text-emerald-800" />
                  <h2 className="text-lg font-semibold">{document.title}</h2>
                </div>
                <p className="mt-3 text-sm leading-6 text-stone-600">{document.content}</p>
                {document.signatureHash !== null ? (
                  <div className="mt-4 rounded-md bg-stone-100 p-3">
                    <p className="text-xs font-semibold uppercase text-stone-500">Firma digital</p>
                    <p className="mt-1 break-all font-mono text-xs text-stone-700">{document.signatureHash}</p>
                    <p className="mt-2 text-xs text-stone-500">
                      Firmado el {document.signedAt === null ? "" : new Date(document.signedAt).toLocaleString("es-MX")}
                    </p>
                  </div>
                ) : null}
              </div>
              {document.status === "SIGNED" ? (
                <span className="inline-flex items-center gap-2 rounded-md bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800">
                  <CheckCircle2 className="h-4 w-4" />
                  Firmado
                </span>
              ) : (
                <form action={signDocumentAction}>
                  <input type="hidden" name="documentId" value={document.id} />
                  <button
                    type="submit"
                    className="rounded-md bg-emerald-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-800"
                  >
                    Firmar documento
                  </button>
                </form>
              )}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
