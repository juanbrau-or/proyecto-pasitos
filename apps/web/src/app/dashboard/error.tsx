"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";

export default function DashboardError({
  error,
  reset,
}: Readonly<{
  error: Error & { digest?: string };
  reset: () => void;
}>) {
  return (
    <section className="rounded-lg border border-red-200 bg-red-50 p-6 text-red-950">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5" />
        <div>
          <h1 className="text-lg font-semibold">No fue posible cargar esta seccion</h1>
          <p className="mt-2 max-w-2xl text-sm text-red-800">
            Hubo un problema al consultar servicios externos. Puedes reintentar sin perder la sesion actual.
          </p>
          {error.digest !== undefined ? <p className="mt-2 font-mono text-xs text-red-700">{error.digest}</p> : null}
          <button
            type="button"
            onClick={reset}
            className="mt-4 inline-flex items-center gap-2 rounded-md bg-red-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-800"
          >
            <RotateCcw className="h-4 w-4" />
            Reintentar
          </button>
        </div>
      </div>
    </section>
  );
}
