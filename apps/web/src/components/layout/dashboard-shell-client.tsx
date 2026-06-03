"use client";

import { LogOut, PanelLeftClose, PanelLeftOpen, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { DashboardNav } from "@/components/layout/dashboard-nav";
import { roleLabels } from "@/lib/rbac";
import type { CurrentUser } from "@/lib/auth";

const sidebarStorageKey = "pasitos-sidebar-collapsed";

type ServerAction = () => void | Promise<void>;

function subscribeToSidebarPreference(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener("pasitos-sidebar-preference", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("pasitos-sidebar-preference", callback);
  };
}

function getSidebarPreference() {
  return window.localStorage.getItem(sidebarStorageKey) ?? "false";
}

function getServerSidebarPreference() {
  return "false";
}

export function DashboardShellClient({
  user,
  logout,
  children,
}: {
  user: CurrentUser;
  logout: ServerAction;
  children: React.ReactNode;
}) {
  const collapsed = useSyncExternalStore(
    subscribeToSidebarPreference,
    getSidebarPreference,
    getServerSidebarPreference,
  ) === "true";

  function toggleSidebar() {
    window.localStorage.setItem(sidebarStorageKey, String(!collapsed));
    window.dispatchEvent(new Event("pasitos-sidebar-preference"));
  }

  return (
    <div className={collapsed ? "app-shell sidebar-collapsed" : "app-shell"}>
      <aside className="sidebar" aria-label="Barra lateral del dashboard">
        <div className="brand-row">
          <div className="brand-block">
            <div className="brand-mark"><ShieldCheck size={22} /></div>
            <div className="sidebar-label">
              <p className="brand-title">Pasitos</p>
              <p className="brand-subtitle">Plataforma interna</p>
            </div>
          </div>
          <button
            aria-label={collapsed ? "Expandir menú" : "Contraer menú"}
            className="icon-button sidebar-toggle"
            onClick={toggleSidebar}
            title={collapsed ? "Expandir menú" : "Contraer menú"}
            type="button"
          >
            {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
        </div>

        <DashboardNav role={user.role} collapsed={collapsed} />

        <div className="sidebar-footer">
          <div className="sidebar-label">
            <p className="user-name">{user.name}</p>
            <p className="user-role">{roleLabels[user.role]}</p>
            <Link className="privacy-link" href="/aviso-de-privacidad">Aviso de privacidad</Link>
          </div>
          <form action={logout}>
            <button className="icon-button" type="submit" title="Cerrar sesión" aria-label="Cerrar sesión">
              <LogOut size={18} />
            </button>
          </form>
        </div>
      </aside>
      <main className="main-panel">{children}</main>
    </div>
  );
}
