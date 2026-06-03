import { logoutAction } from "@/app/actions/auth";
import { DashboardShellClient } from "@/components/layout/dashboard-shell-client";
import type { CurrentUser } from "@/lib/auth";

export function DashboardShell({ user, children }: { user: CurrentUser; children: React.ReactNode }) {
  return <DashboardShellClient user={user} logout={logoutAction}>{children}</DashboardShellClient>;
}
