import Link from "next/link";
import { AlertTriangle, BadgeCheck, Download, ShieldCheck } from "lucide-react";
import { getCertificatePdfDownload } from "@/lib/certificates";
import { certificatesRepository } from "@/lib/db/repositories";

interface VerifyPageProps {
  params: Promise<{
    id: string;
  }>;
}

export default async function VerifyPage({ params }: VerifyPageProps) {
  const { id } = await params;
  const certificate = await certificatesRepository.findById(id);
  const download = certificate === null ? null : await getCertificatePdfDownload(certificate.id);

  return (
    <main className="min-h-screen bg-stone-50 px-6 py-10 text-stone-950">
      <section className="mx-auto max-w-4xl overflow-hidden rounded-lg border border-stone-200 bg-white shadow-sm">
        {certificate === null ? (
          <div>
            <div className="bg-red-700 px-6 py-8 text-white">
              <div className="flex items-center gap-3">
                <AlertTriangle className="h-10 w-10" />
                <div>
                  <p className="text-sm font-semibold uppercase tracking-wide text-red-100">Alerta de validacion</p>
                  <h1 className="mt-1 text-3xl font-semibold">Certificado No Valido o Falsificado</h1>
                </div>
              </div>
            </div>
            <div className="p-6">
              <p className="text-base leading-7 text-stone-700">
                El identificador consultado no corresponde a un certificado emitido por Pasitos. No aceptes este
                documento como constancia oficial sin validacion institucional adicional.
              </p>
              <div className="mt-5 rounded-md bg-red-50 p-4">
                <p className="text-sm font-semibold text-red-900">ID consultado</p>
                <p className="mt-1 break-all font-mono text-sm text-red-800">{id}</p>
              </div>
            </div>
          </div>
        ) : (
          <div>
            <div className="bg-emerald-800 px-6 py-8 text-white">
              <div className="flex items-center gap-3">
                <BadgeCheck className="h-10 w-10" />
                <div>
                  <p className="text-sm font-semibold uppercase tracking-wide text-emerald-100">
                    Validacion publica Pasitos
                  </p>
                  <h1 className="mt-1 text-3xl font-semibold">Certificado Verificado Exitosamente</h1>
                </div>
              </div>
            </div>

            <div className="grid gap-6 p-6 lg:grid-cols-[1fr_260px]">
              <div>
                <div className="mb-6 flex items-center gap-2 text-emerald-800">
                  <ShieldCheck className="h-5 w-5" />
                  <p className="text-sm font-semibold">Este certificado existe en el registro oficial.</p>
                </div>
                <dl className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-md bg-stone-100 p-4">
                    <dt className="text-xs font-semibold uppercase text-stone-500">Alumno</dt>
                    <dd className="mt-1 text-lg font-medium">{certificate.studentName}</dd>
                  </div>
                  <div className="rounded-md bg-stone-100 p-4">
                    <dt className="text-xs font-semibold uppercase text-stone-500">Curso</dt>
                    <dd className="mt-1 text-lg font-medium">{certificate.course}</dd>
                  </div>
                  <div className="rounded-md bg-stone-100 p-4">
                    <dt className="text-xs font-semibold uppercase text-stone-500">Fecha de emision</dt>
                    <dd className="mt-1 text-lg font-medium">
                      {new Date(certificate.issueDate).toLocaleDateString("es-MX", { dateStyle: "long" })}
                    </dd>
                  </div>
                  <div className="rounded-md bg-stone-100 p-4">
                    <dt className="text-xs font-semibold uppercase text-stone-500">Identificador criptografico</dt>
                    <dd className="mt-1 break-all font-mono text-sm">{certificate.id}</dd>
                  </div>
                </dl>
              </div>

              <aside className="rounded-lg border border-stone-200 bg-stone-50 p-4">
                <h2 className="text-base font-semibold">PDF oficial</h2>
                <p className="mt-2 text-sm leading-6 text-stone-600">
                  La descarga se entrega mediante una URL firmada temporal desde almacenamiento privado.
                </p>
                {download === null ? (
                  <p className="mt-4 rounded-md bg-amber-50 p-3 text-sm text-amber-800">
                    El PDF privado todavia no esta disponible para este registro.
                  </p>
                ) : (
                  <a
                    href={download.url}
                    className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-md bg-emerald-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-800"
                  >
                    <Download className="h-4 w-4" />
                    Descargar PDF
                  </a>
                )}
              </aside>
            </div>
          </div>
        )}
        <div className="border-t border-stone-200 px-6 py-4">
          <Link href="/" className="text-sm font-medium text-emerald-800 hover:text-emerald-700">
            Ir a Pasitos
          </Link>
        </div>
      </section>
    </main>
  );
}
