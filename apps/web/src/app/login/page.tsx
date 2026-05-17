import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { loginAction } from "@/app/actions";

interface LoginPageProps {
  searchParams: Promise<{
    error?: string;
    next?: string;
  }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;

  return (
    <main className="flex min-h-screen items-center justify-center bg-stone-50 px-6 py-12 text-stone-950">
      <section className="w-full max-w-md rounded-lg border border-stone-200 bg-white p-6 shadow-sm">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-md bg-emerald-900 text-white">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold">Acceso Pasitos</h1>
            <p className="text-sm text-stone-500">Panel administrativo seguro</p>
          </div>
        </div>

        {params.error === "invalid" ? (
          <p className="mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            Credenciales invalidas o usuario inactivo.
          </p>
        ) : null}

        <form action={loginAction} className="space-y-4">
          <input type="hidden" name="next" value={params.next ?? "/dashboard"} />
          <label className="block">
            <span className="text-sm font-medium text-stone-700">Correo</span>
            <input
              name="email"
              type="email"
              defaultValue="admin@pasitos.local"
              className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 text-sm outline-none transition focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100"
              required
            />
          </label>
          <label className="block">
            <span className="text-sm font-medium text-stone-700">Contrasena</span>
            <input
              name="password"
              type="password"
              defaultValue="pasitos-admin"
              className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 text-sm outline-none transition focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100"
              required
            />
          </label>
          <button
            type="submit"
            className="w-full rounded-md bg-emerald-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-800"
          >
            Entrar
          </button>
        </form>

        <div className="mt-5 space-y-1 rounded-md bg-stone-100 p-3 text-xs text-stone-600">
          <p>ADMIN: admin@pasitos.local / pasitos-admin</p>
          <p>STAFF: staff@pasitos.local / pasitos-staff</p>
          <p>DIRECTOR: directora@pasitos.local / pasitos-director</p>
        </div>
        <Link href="/" className="mt-5 inline-block text-sm font-medium text-emerald-800 hover:text-emerald-700">
          Volver al inicio
        </Link>
      </section>
    </main>
  );
}
