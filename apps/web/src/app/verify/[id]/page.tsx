import Link from "next/link";
import { AlertTriangle, BadgeCheck } from "lucide-react";
import { certificatesRepository } from "@/lib/db/repositories";

interface VerifyPageProps {
  params: Promise<{
    id: string;
  }>;
}

export default async function VerifyPage({ params }: VerifyPageProps) {
  const { id } = await params;
  const certificate = await certificatesRepository.findById(id);

  return (
    <main className="flex min-h-screen items-center justify-center bg-stone-50 px-6 py-12 text-stone-950">
      <section className="w-full max-w-2xl rounded-lg border border-stone-200 bg-white p-6 shadow-sm">
        {certificate === null ? (
          <div>
            <div className="flex items-center gap-3 text-red-700">
              <AlertTriangle className="h-8 w-8" />
              <h1 className="text-2xl font-semibold">Certificado no encontrado</h1>
            </div>
            <p className="mt-4 text-stone-600">
              El ID proporcionado no corresponde a un certificado emitido por Pasitos o pudo haber sido revocado.
            </p>
          </div>
        ) : (
          <div>
            <div className="flex items-center gap-3 text-emerald-800">
              <BadgeCheck className="h-8 w-8" />
              <h1 className="text-2xl font-semibold">Certificado legitimo</h1>
            </div>
            <dl className="mt-6 grid gap-4 sm:grid-cols-2">
              <div className="rounded-md bg-stone-100 p-4">
                <dt className="text-xs font-semibold uppercase text-stone-500">Alumno</dt>
                <dd className="mt-1 text-lg font-medium">{certificate.studentName}</dd>
              </div>
              <div className="rounded-md bg-stone-100 p-4">
                <dt className="text-xs font-semibold uppercase text-stone-500">Curso</dt>
                <dd className="mt-1 text-lg font-medium">{certificate.courseName}</dd>
              </div>
              <div className="rounded-md bg-stone-100 p-4">
                <dt className="text-xs font-semibold uppercase text-stone-500">Expedicion</dt>
                <dd className="mt-1 text-lg font-medium">
                  {new Date(certificate.issuedAt).toLocaleDateString("es-MX", { dateStyle: "long" })}
                </dd>
              </div>
              <div className="rounded-md bg-stone-100 p-4">
                <dt className="text-xs font-semibold uppercase text-stone-500">ID</dt>
                <dd className="mt-1 break-all font-mono text-sm">{certificate.id}</dd>
              </div>
            </dl>
          </div>
        )}
        <Link href="/" className="mt-6 inline-block text-sm font-medium text-emerald-800 hover:text-emerald-700">
          Ir a Pasitos
        </Link>
      </section>
    </main>
  );
}
