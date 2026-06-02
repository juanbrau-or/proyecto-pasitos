import { LogIn, Search, ShieldCheck } from "lucide-react";
import Link from "next/link";

export default function HomePage() {
  return (
    <main className="home-shell">
      <section className="home-hero">
        <div className="brand-block" style={{ color: "var(--ink)" }}>
          <div className="brand-mark" style={{ background: "var(--surface-soft)", color: "var(--purple-dark)" }}>
            <ShieldCheck size={24} />
          </div>
          <div>
            <p className="brand-title">Pasitos</p>
            <p className="brand-subtitle" style={{ color: "var(--muted)" }}>Plataforma institucional</p>
          </div>
        </div>

        <div>
          <p className="eyebrow">Certificados y administracion segura</p>
          <h1 className="page-title">Consulta publica e ingreso interno</h1>
          <p className="page-description">
            Entra al sistema administrativo o verifica un certificado digital con su identificador.
          </p>
        </div>
      </section>

      <section className="home-actions">
        <div className="card home-card">
          <LogIn color="var(--blue)" size={30} />
          <div>
            <h2 className="section-title">Ingresar al sistema</h2>
            <p className="page-description">
              Acceso para ADMIN, STAFF y LECTOR con permisos internos segun rol.
            </p>
          </div>
          <Link className="button" href="/login">
            <LogIn size={17} /> Ingresar al sistema
          </Link>
        </div>

        <div className="card home-card">
          <Search color="var(--pink)" size={30} />
          <div>
            <h2 className="section-title">Verificar certificado</h2>
            <p className="page-description">
              Revisa el estado, la huella criptografica y la firma institucional de un certificado.
            </p>
          </div>
          <form className="form-grid" method="get" action="/verify">
            <div className="field">
              <label htmlFor="id">ID del certificado</label>
              <input id="id" name="id" required placeholder="cert_..." />
            </div>
            <button className="secondary-button" type="submit">
              <Search size={17} /> Verificar certificado
            </button>
          </form>
        </div>
      </section>

      <footer className="public-footer">
        <Link href="/aviso-de-privacidad">Aviso de privacidad</Link>
      </footer>
    </main>
  );
}
