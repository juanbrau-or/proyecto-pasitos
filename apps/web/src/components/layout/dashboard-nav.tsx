"use client";

import { BarChart3, FileArchive, Gauge, ScrollText, ShieldCheck, Stamp, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { can, navItems, type Role } from "@/lib/rbac";

const icons: Record<string, React.ReactNode> = {
  Resumen: <Gauge size={18} />,
  Certificados: <Stamp size={18} />,
  "Expedientes seguros": <FileArchive size={18} />,
  Analítica: <BarChart3 size={18} />,
  Auditoría: <ScrollText size={18} />,
  Usuarios: <Users size={18} />,
};

function isActivePath(pathname: string, href: string): boolean {
  if (href === "/dashboard") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function DashboardNav({ role, collapsed = false }: { role: Role; collapsed?: boolean }) {
  const pathname = usePathname();
  const visibleItems = navItems.filter((item) => can(role, item.permission));
  const verifyActive = pathname === "/verify" || pathname.startsWith("/verify/");

  return (
    <nav className="nav-list" aria-label="Navegación principal">
      {visibleItems.map((item) => (
        <Link
          aria-current={isActivePath(pathname, item.href) ? "page" : undefined}
          className={isActivePath(pathname, item.href) ? "nav-link active" : "nav-link"}
          href={item.href}
          key={item.href}
          title={collapsed ? item.label : undefined}
        >
          {icons[item.label]}
          <span>{item.label}</span>
        </Link>
      ))}
      <Link
        aria-current={verifyActive ? "page" : undefined}
        className={verifyActive ? "nav-link public-link active" : "nav-link public-link"}
        href="/verify"
        title={collapsed ? "Verificación pública" : undefined}
      >
        <ShieldCheck size={18} />
        <span>Verificación pública</span>
      </Link>
    </nav>
  );
}
