import { Search, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

export default async function VerifyPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>;
}) {
  const params = await searchParams;
  if (params.id?.trim()) redirect(`/verify/${encodeURIComponent(params.id.trim())}`);

  return (
    <main className="verify-shell">
      <section className="card verify-card">
        <div className="brand-block" style={{ color: "var(--ink)", marginBottom: 20 }}>
          <div className="brand-mark" style={{ background: "var(--surface-soft)", color: "var(--purple-dark)" }}>
            <ShieldCheck size={24} />
          </div>
          <div>
            <p className="brand-title">Pasitos</p>
            <p className="brand-subtitle" style={{ color: "var(--muted)" }}>Verificación pública</p>
          </div>
        </div>
        <p className="eyebrow">Certificados digitales</p>
        <h1 className="page-title">Verificar certificado</h1>
        <p className="page-description">Ingresa el identificador del certificado o abre el QR incluido en el PDF institucional.</p>
        <form className="form-grid" method="get" action="/verify" style={{ marginTop: 22 }}>
          <div className="field">
            <label htmlFor="id">ID del certificado</label>
            <input id="id" name="id" required placeholder="A7K9M2Q8X4P6Z2RT" />
          </div>
          <button className="button" type="submit"><Search size={17} /> Verificar</button>
        </form>
        <Link className="privacy-public-link" href="/aviso-de-privacidad">Aviso de privacidad</Link>
      </section>
    </main>
  );
}
