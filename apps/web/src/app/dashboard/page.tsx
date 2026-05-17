import Link from "next/link";
import { Award, FileSignature, FolderLock, ShieldCheck } from "lucide-react";
import { auditLogsRepository, certificatesRepository, documentsRepository, secureFilesRepository } from "@/lib/db/repositories";
import { requireSession } from "@/lib/auth";

interface DashboardPageProps {
  searchParams: Promise<{
    access?: string;
  }>;
}

export default async function DashboardPage({ searchParams }: DashboardPageProps) {
  const session = await requireSession();
  const params = await searchParams;
  const [certificates, documents, files, logs] = await Promise.all([
    certificatesRepository.findMany(),
    documentsRepository.findMany(),
    secureFilesRepository.findMany(),
    auditLogsRepository.findMany(),
  ]);

  const metrics = [
    { label: "Certificados", value: certificates.length, href: "/dashboard/certificates", icon: Award },
    {
      label: "Pendientes de firma",
      value: documents.filter((document) => document.status === "PENDING").length,
      href: "/dashboard/signatures",
      icon: FileSignature,
    },
    { label: "Expedientes cifrados", value: files.length, href: "/dashboard/files", icon: FolderLock },
    { label: "Eventos auditados", value: logs.length, href: "/dashboard/files", icon: ShieldCheck },
  ];

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-stone-950">Resumen operativo</h1>
        <p className="mt-1 text-sm text-stone-600">
          Sesion activa para {session.name}. Los accesos se restringen por rol desde middleware y servidor.
        </p>
      </div>
      {params.access === "denied" ? (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Acceso denegado. Tu rol no tiene permiso para consultar esa seccion.
        </div>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map((metric) => {
          const Icon = metric.icon;
          return (
            <Link key={metric.label} href={metric.href} className="rounded-lg border border-stone-200 bg-white p-4 shadow-sm transition hover:border-emerald-300">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-stone-600">{metric.label}</p>
                <Icon className="h-5 w-5 text-emerald-800" />
              </div>
              <p className="mt-3 text-3xl font-semibold text-stone-950">{metric.value}</p>
            </Link>
          );
        })}
      </div>
      <section className="rounded-lg border border-stone-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-semibold">Ultimos eventos de auditoria</h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[620px] text-left text-sm">
            <thead className="border-b border-stone-200 text-xs uppercase text-stone-500">
              <tr>
                <th className="py-2 pr-3">Fecha</th>
                <th className="py-2 pr-3">Usuario</th>
                <th className="py-2 pr-3">Accion</th>
                <th className="py-2 pr-3">Recurso</th>
                <th className="py-2 pr-3">Estado</th>
              </tr>
            </thead>
            <tbody>
              {logs.toReversed().slice(0, 8).map((log) => (
                <tr key={log.id} className="border-b border-stone-100">
                  <td className="py-2 pr-3 text-stone-600">{new Date(log.timestamp).toLocaleString("es-MX")}</td>
                  <td className="py-2 pr-3">{log.userRole}</td>
                  <td className="py-2 pr-3">{log.action}</td>
                  <td className="py-2 pr-3 font-mono text-xs">{log.resourceId}</td>
                  <td className="py-2 pr-3">{log.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </section>
  );
}
