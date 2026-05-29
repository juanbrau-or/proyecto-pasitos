import { BarChart3, ClipboardSignature, FileArchive, Gauge, LogOut, ScrollText, ShieldCheck, Stamp, Users } from "lucide-react";
import Link from "next/link";
import { logoutAction } from "@/app/actions/auth";
import { can, navItems, roleLabels } from "@/lib/rbac";
import type { CurrentUser } from "@/lib/auth";

const icons: Record<string, React.ReactNode> = {
  Resumen: <Gauge size={18} />,
  Certificados: <Stamp size={18} />,
  Documentos: <ClipboardSignature size={18} />,
  Expedientes: <FileArchive size={18} />,
  Analitica: <BarChart3 size={18} />,
  Auditoria: <ScrollText size={18} />,
  Usuarios: <Users size={18} />,
};

export function DashboardShell({ user, children }: { user: CurrentUser; children: React.ReactNode }) {
  const visibleItems = navItems.filter((item) => can(user.role, item.permission));

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand-block">
          <div className="brand-mark"><ShieldCheck size={22} /></div>
          <div>
            <p className="brand-title">Pasitos</p>
            <p className="brand-subtitle">Plataforma interna</p>
          </div>
        </div>

        <nav className="nav-list" aria-label="Navegacion principal">
          {visibleItems.map((item) => (
            <Link className="nav-link" href={item.href} key={item.href}>
              {icons[item.label]}
              <span>{item.label}</span>
            </Link>
          ))}
          <Link className="nav-link public-link" href="/verify">
            <ShieldCheck size={18} />
            <span>Verificacion publica</span>
          </Link>
        </nav>

        <div className="sidebar-footer">
          <div>
            <p className="user-name">{user.name}</p>
            <p className="user-role">{roleLabels[user.role]}</p>
          </div>
          <form action={logoutAction}>
            <button className="icon-button" type="submit" title="Cerrar sesion" aria-label="Cerrar sesion">
              <LogOut size={18} />
            </button>
          </form>
        </div>
      </aside>
      <main className="main-panel">{children}</main>
    </div>
  );
}
