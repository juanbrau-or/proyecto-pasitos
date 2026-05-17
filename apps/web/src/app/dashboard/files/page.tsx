import Link from "next/link";
import { Eye, FolderLock, LockKeyhole } from "lucide-react";
import { createSecureFileAction } from "@/app/actions";
import { requireSession } from "@/lib/auth";
import { auditLogsRepository, secureFilesRepository } from "@/lib/db/repositories";
import { getSecureFileAccess } from "@/lib/storage";

interface FilesPageProps {
  searchParams: Promise<{
    preview?: string;
  }>;
}

export default async function FilesPage({ searchParams }: FilesPageProps) {
  const session = await requireSession(["ADMIN", "STAFF", "DIRECTOR"]);
  const params = await searchParams;
  const [files, logs] = await Promise.all([secureFilesRepository.findMany(), auditLogsRepository.findMany()]);
  const preview = params.preview === undefined ? null : await getSecureFileAccess(params.preview, session);

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Expedientes seguros</h1>
        <p className="mt-1 text-sm text-stone-600">
          Los datos se cifran con AES-256-GCM en reposo y cada lectura o escritura queda auditada.
        </p>
      </div>
      <form action={createSecureFileAction} className="grid gap-4 rounded-lg border border-stone-200 bg-white p-5 shadow-sm lg:grid-cols-[1fr_1fr]">
        <label className="block">
          <span className="text-sm font-medium text-stone-700">Beneficiario</span>
          <input name="beneficiaryName" className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 text-sm outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100" required />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-stone-700">Nombre de archivo</span>
          <input name="fileName" placeholder="historial.txt" className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 text-sm outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100" required />
        </label>
        <label className="block lg:col-span-2">
          <span className="text-sm font-medium text-stone-700">Contenido sensible</span>
          <textarea name="content" rows={4} className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 text-sm outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100" required />
        </label>
        <button type="submit" className="inline-flex items-center justify-center gap-2 rounded-md bg-emerald-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-800 lg:w-fit">
          <LockKeyhole className="h-4 w-4" />
          Cifrar y guardar
        </button>
      </form>
      {preview !== null ? (
        <section className="rounded-lg border border-emerald-200 bg-emerald-50 p-5">
          <h2 className="text-base font-semibold text-emerald-950">Acceso firmado: {preview.record.fileName}</h2>
          {preview.signedUrl === null ? (
            <p className="mt-3 rounded-md bg-white p-4 text-sm text-stone-700">
              El archivo existe en la base de datos, pero el almacenamiento S3 no esta configurado o no respondio.
            </p>
          ) : (
            <div className="mt-3 rounded-md bg-white p-4">
              <a href={preview.signedUrl} className="text-sm font-semibold text-emerald-800 hover:text-emerald-700">
                Abrir URL firmada privada
              </a>
              <p className="mt-2 text-xs text-stone-500">
                Expira el {preview.expiresAt === null ? "" : new Date(preview.expiresAt).toLocaleString("es-MX")}
              </p>
            </div>
          )}
        </section>
      ) : null}
      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <section className="rounded-lg border border-stone-200 bg-white shadow-sm">
          <div className="flex items-center gap-2 border-b border-stone-200 px-4 py-3">
            <FolderLock className="h-5 w-5 text-emerald-800" />
            <h2 className="font-semibold">Archivos cifrados</h2>
          </div>
          <div className="divide-y divide-stone-100">
            {files.length === 0 ? (
              <p className="px-4 py-6 text-sm text-stone-500">Aun no hay expedientes cifrados.</p>
            ) : (
              files.toReversed().map((file) => (
                <div key={file.id} className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-medium">{file.fileName}</p>
                    <p className="text-sm text-stone-500">{file.beneficiaryName}</p>
                  </div>
                  <Link href={`/dashboard/files?preview=${file.id}`} className="inline-flex items-center gap-2 rounded-md border border-stone-200 px-3 py-2 text-sm font-medium hover:bg-stone-50">
                    <Eye className="h-4 w-4" />
                    Leer
                  </Link>
                </div>
              ))
            )}
          </div>
        </section>
        <section className="rounded-lg border border-stone-200 bg-white p-4 shadow-sm">
          <h2 className="font-semibold">Auditoria reciente</h2>
          <div className="mt-3 space-y-3">
            {logs.toReversed().slice(0, 10).map((log) => (
              <div key={log.id} className="border-b border-stone-100 pb-3 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-medium">{log.action}</span>
                  <span className="text-xs text-stone-500">{log.status}</span>
                </div>
                <p className="mt-1 break-all font-mono text-xs text-stone-500">{log.resourceId}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </section>
  );
}
