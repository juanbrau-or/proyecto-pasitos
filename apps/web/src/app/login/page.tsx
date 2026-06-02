import { ShieldCheck } from "lucide-react";
import { loginAction } from "@/app/actions/auth";
import { getCurrentUser } from "@/lib/auth";
import Link from "next/link";
import { redirect } from "next/navigation";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const user = await getCurrentUser();
  if (user) redirect("/dashboard");
  const params = await searchParams;

  return (
    <main className="login-shell">
      <section className="card login-card">
        <div className="brand-block" style={{ color: "var(--ink)", marginBottom: 22 }}>
          <div className="brand-mark" style={{ background: "var(--surface-soft)", color: "var(--purple-dark)" }}>
            <ShieldCheck size={24} />
          </div>
          <div>
            <p className="brand-title">Pasitos</p>
            <p className="brand-subtitle" style={{ color: "var(--muted)" }}>Acceso interno seguro</p>
          </div>
        </div>

        <p className="eyebrow">Plataforma administrativa</p>
        <h1 className="page-title">Iniciar sesion</h1>
        <p className="page-description">Usa una cuenta interna para operar certificados y expedientes seguros.</p>

        {params.error ? <div className="notice" style={{ borderColor: "#fecdd3", background: "#fff1f2", color: "#be123c" }}>Credenciales invalidas o usuario inactivo.</div> : null}

        <form action={loginAction} className="form-grid" style={{ marginTop: 22 }}>
          <input type="hidden" name="next" value={params.next ?? "/dashboard"} />
          <div className="field">
            <label htmlFor="email">Correo</label>
            <input id="email" name="email" type="email" autoComplete="email" required placeholder="admin1@pasitos.local" />
          </div>
          <div className="field">
            <label htmlFor="password">Contrasena</label>
            <input id="password" name="password" type="password" autoComplete="current-password" required placeholder="pasitos-admin-1" />
          </div>
          <button className="button" type="submit">Entrar</button>
        </form>

        <div style={{ marginTop: 18, border: "1px solid var(--line)", borderRadius: 8, padding: 14, background: "var(--surface-soft)" }}>
          <p style={{ margin: "0 0 8px", fontWeight: 800 }}>Usuarios demo</p>
          <p className="page-description" style={{ margin: 0 }}>admin1@pasitos.local / pasitos-admin-1</p>
          <p className="page-description" style={{ marginTop: 4 }}>staff1@pasitos.local / pasitos-staff-1</p>
          <p className="page-description" style={{ marginTop: 4 }}>lector1@pasitos.local / pasitos-lector-1</p>
        </div>
        <Link className="privacy-public-link" href="/aviso-de-privacidad">Aviso de privacidad</Link>
      </section>
    </main>
  );
}
