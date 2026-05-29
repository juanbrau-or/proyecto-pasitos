import { cn } from "@/lib/utils";

const variants: Record<string, string> = {
  VALID: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  EXPIRED: "bg-amber-50 text-amber-800 ring-amber-200",
  REVOKED: "bg-rose-50 text-rose-800 ring-rose-200",
  DELETED: "bg-slate-100 text-slate-700 ring-slate-200",
  NOT_FOUND: "bg-slate-100 text-slate-700 ring-slate-200",
  DRAFT: "bg-slate-100 text-slate-700 ring-slate-200",
  PENDING_SIGNATURE: "bg-blue-50 text-blue-800 ring-blue-200",
  SIGNED: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  REJECTED: "bg-rose-50 text-rose-800 ring-rose-200",
  SUCCESS: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  DENIED: "bg-rose-50 text-rose-800 ring-rose-200",
  ERROR: "bg-amber-50 text-amber-800 ring-amber-200",
  ACTIVE: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  INACTIVE: "bg-slate-100 text-slate-700 ring-slate-200",
};

export function StatusPill({ value, children }: { value: string; children: React.ReactNode }) {
  return <span className={cn("status-pill", variants[value] ?? variants.DRAFT)}>{children}</span>;
}
