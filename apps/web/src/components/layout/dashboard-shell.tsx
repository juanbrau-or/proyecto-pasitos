import Link from "next/link";
import { Award, BarChart3, FileSignature, FolderLock, LayoutDashboard, LogOut } from "lucide-react";
import { logoutAction } from "@/app/actions";
import type { AuthSession } from "@/types/auth";

const navigation = [
  { href: "/dashboard", label: "Resumen", icon: LayoutDashboard },
  { href: "/dashboard/analytics", label: "Analitica", icon: BarChart3 },
  { href: "/dashboard/certificates", label: "Certificados", icon: Award },
  { href: "/dashboard/signatures", label: "Firmas", icon: FileSignature },
  { href: "/dashboard/files", label: "Expedientes", icon: FolderLock },
];

export function DashboardShell({
  session,
  children,
}: Readonly<{
  session: AuthSession;
  children: React.ReactNode;
}>) {
  return (
    <div className="min-h-screen bg-stone-50 text-stone-950">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <Link href="/dashboard" className="text-lg font-semibold text-emerald-900">
            Pasitos
          </Link>
          <div className="flex items-center gap-4">
            <div className="text-right text-sm">
              <p className="font-medium text-stone-900">{session.name}</p>
              <p className="text-stone-500">{session.role}</p>
            </div>
            <form action={logoutAction}>
              <button
                type="submit"
                className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-stone-200 text-stone-600 transition hover:bg-stone-100"
                aria-label="Cerrar sesion"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      </header>
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-6 py-6 md:grid-cols-[220px_1fr]">
        <nav className="flex gap-2 overflow-x-auto md:flex-col">
          {navigation.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="inline-flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-stone-700 transition hover:bg-white hover:text-emerald-900"
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <main>{children}</main>
      </div>
    </div>
  );
}
