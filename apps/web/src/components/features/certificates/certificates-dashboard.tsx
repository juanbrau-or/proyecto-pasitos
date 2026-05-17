"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Download, ExternalLink, Loader2, Plus, Search, X } from "lucide-react";
import { issueCertificateAction } from "@/app/actions/certificates";
import type { CertificateRecord } from "@/types/domain";

export function CertificatesDashboard({
  certificates,
}: Readonly<{
  certificates: CertificateRecord[];
}>) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [studentName, setStudentName] = useState("");
  const [course, setCourse] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const filteredCertificates = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    if (normalizedQuery === "") {
      return certificates;
    }

    return certificates.filter((certificate) =>
      [certificate.studentName, certificate.course, certificate.id]
        .join(" ")
        .toLowerCase()
        .includes(normalizedQuery),
    );
  }, [certificates, query]);

  function submitCertificate(): void {
    setMessage(null);
    startTransition(async () => {
      const result = await issueCertificateAction({ studentName, course });
      if (!result.success) {
        setMessage(result.error);
        return;
      }

      setStudentName("");
      setCourse("");
      setIsFormOpen(false);
      setMessage("Certificado emitido correctamente.");
      router.refresh();
    });
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Certificacion digital</h1>
          <p className="mt-1 text-sm text-stone-600">
            Emite PDFs oficiales con QR, resguardo privado en MinIO/S3 y validacion publica.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setIsFormOpen(true)}
          className="inline-flex items-center justify-center gap-2 rounded-md bg-emerald-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-800"
        >
          <Plus className="h-4 w-4" />
          Emitir certificado
        </button>
      </div>

      {message !== null ? (
        <div className="rounded-md border border-stone-200 bg-white px-4 py-3 text-sm text-stone-700 shadow-sm">
          {message}
        </div>
      ) : null}

      {isFormOpen ? (
        <section className="rounded-lg border border-stone-200 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold">Nuevo certificado</h2>
              <p className="mt-1 text-sm text-stone-500">El PDF se generara y subira al bucket privado.</p>
            </div>
            <button
              type="button"
              onClick={() => setIsFormOpen(false)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-stone-200 text-stone-600 hover:bg-stone-100"
              aria-label="Cerrar formulario"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              submitCertificate();
            }}
            className="mt-5 grid gap-4 md:grid-cols-[1fr_1fr_auto] md:items-end"
          >
            <label className="block">
              <span className="text-sm font-medium text-stone-700">Alumno</span>
              <input
                value={studentName}
                onChange={(event) => setStudentName(event.target.value)}
                className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 text-sm outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100"
                required
              />
            </label>
            <label className="block">
              <span className="text-sm font-medium text-stone-700">Curso</span>
              <input
                value={course}
                onChange={(event) => setCourse(event.target.value)}
                className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 text-sm outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100"
                required
              />
            </label>
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex items-center justify-center gap-2 rounded-md bg-emerald-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-stone-400"
            >
              {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              {isPending ? "Emitiendo" : "Emitir"}
            </button>
          </form>
        </section>
      ) : null}

      <section className="rounded-lg border border-stone-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-stone-200 px-4 py-4 md:flex-row md:items-center md:justify-between">
          <h2 className="font-semibold">Certificados emitidos</h2>
          <label className="relative block w-full md:w-80">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-stone-400" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar por alumno, curso o ID"
              className="w-full rounded-md border border-stone-300 py-2 pl-9 pr-3 text-sm outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100"
            />
          </label>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[840px] text-left text-sm">
            <thead className="border-b border-stone-200 text-xs uppercase text-stone-500">
              <tr>
                <th className="px-4 py-3">Alumno</th>
                <th className="px-4 py-3">Curso</th>
                <th className="px-4 py-3">Expedicion</th>
                <th className="px-4 py-3">Resguardo</th>
                <th className="px-4 py-3">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {filteredCertificates.map((certificate) => (
                <tr key={certificate.id} className="border-b border-stone-100">
                  <td className="px-4 py-3 font-medium">{certificate.studentName}</td>
                  <td className="px-4 py-3">{certificate.course}</td>
                  <td className="px-4 py-3 text-stone-600">
                    {new Date(certificate.issueDate).toLocaleDateString("es-MX")}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-md bg-stone-100 px-2 py-1 text-xs font-medium text-stone-600">
                      {certificate.pdfStorageKey === null ? "Pendiente" : "S3 privado"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2">
                      <Link
                        href={`/verify/${certificate.id}`}
                        className="inline-flex items-center gap-1 rounded-md border border-stone-200 px-2 py-1 text-xs font-medium hover:bg-stone-50"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Verificar
                      </Link>
                      <Link
                        href={`/api/certificates/${certificate.id}/pdf`}
                        className="inline-flex items-center gap-1 rounded-md border border-stone-200 px-2 py-1 text-xs font-medium hover:bg-stone-50"
                      >
                        <Download className="h-3.5 w-3.5" />
                        PDF
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filteredCertificates.length === 0 ? (
            <p className="px-4 py-8 text-sm text-stone-500">No hay certificados que coincidan con la busqueda.</p>
          ) : null}
        </div>
      </section>
    </section>
  );
}
