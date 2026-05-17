import Link from "next/link";
import { Download, ExternalLink } from "lucide-react";
import { createCertificateAction } from "@/app/actions";
import { requireSession } from "@/lib/auth";
import { certificatesRepository } from "@/lib/db/repositories";

export default async function CertificatesPage() {
  await requireSession(["ADMIN", "STAFF"]);
  const certificates = (await certificatesRepository.findMany()).toReversed();

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Certificacion digital</h1>
        <p className="mt-1 text-sm text-stone-600">Genera PDFs oficiales con QR y validacion publica por ID unico.</p>
      </div>
      <form action={createCertificateAction} className="grid gap-4 rounded-lg border border-stone-200 bg-white p-5 shadow-sm md:grid-cols-[1fr_1fr_auto] md:items-end">
        <label className="block">
          <span className="text-sm font-medium text-stone-700">Alumno</span>
          <input name="studentName" className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 text-sm outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100" required />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-stone-700">Curso</span>
          <input name="courseName" className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 text-sm outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100" required />
        </label>
        <button type="submit" className="rounded-md bg-emerald-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-800">
          Generar
        </button>
      </form>
      <div className="overflow-x-auto rounded-lg border border-stone-200 bg-white shadow-sm">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="border-b border-stone-200 text-xs uppercase text-stone-500">
            <tr>
              <th className="px-4 py-3">Alumno</th>
              <th className="px-4 py-3">Curso</th>
              <th className="px-4 py-3">Expedicion</th>
              <th className="px-4 py-3">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {certificates.map((certificate) => (
              <tr key={certificate.id} className="border-b border-stone-100">
                <td className="px-4 py-3 font-medium">{certificate.studentName}</td>
                <td className="px-4 py-3">{certificate.courseName}</td>
                <td className="px-4 py-3 text-stone-600">{new Date(certificate.issuedAt).toLocaleDateString("es-MX")}</td>
                <td className="px-4 py-3">
                  <div className="flex gap-2">
                    <Link href={`/verify/${certificate.id}`} className="inline-flex items-center gap-1 rounded-md border border-stone-200 px-2 py-1 text-xs font-medium hover:bg-stone-50">
                      <ExternalLink className="h-3.5 w-3.5" />
                      Verificar
                    </Link>
                    <Link href={`/api/certificates/${certificate.id}/pdf`} className="inline-flex items-center gap-1 rounded-md border border-stone-200 px-2 py-1 text-xs font-medium hover:bg-stone-50">
                      <Download className="h-3.5 w-3.5" />
                      PDF
                    </Link>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
