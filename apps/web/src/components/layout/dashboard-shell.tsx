import { LogOut, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { logoutAction } from "@/app/actions/auth";
import { DashboardNav } from "@/components/layout/dashboard-nav";
import { roleLabels } from "@/lib/rbac";
import type { CurrentUser } from "@/lib/auth";

export function DashboardShell({ user, children }: { user: CurrentUser; children: React.ReactNode }) {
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

        <DashboardNav role={user.role} />

        <div className="sidebar-footer">
          <div>
            <p className="user-name">{user.name}</p>
            <p className="user-role">{roleLabels[user.role]}</p>
            <Link className="privacy-link" href="/aviso-de-privacidad">Aviso de privacidad</Link>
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
