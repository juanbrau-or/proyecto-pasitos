import Link from "next/link";
import { Award, FileSignature, FolderLock, ShieldCheck } from "lucide-react";

export default function Home() {
  return (
    <main className="min-h-screen bg-stone-50 text-stone-950">
      <section className="mx-auto flex min-h-screen max-w-6xl flex-col justify-center px-6 py-12">
        <div className="max-w-3xl">
          <p className="mb-3 inline-flex items-center gap-2 rounded-md bg-emerald-50 px-3 py-1 text-sm font-medium text-emerald-800">
            <ShieldCheck className="h-4 w-4" />
            Plataforma administrativa segura
          </p>
          <h1 className="text-4xl font-semibold tracking-normal text-emerald-950 sm:text-6xl">
            Pasitos
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-8 text-stone-650">
            Certificacion digital, firma electronica y expedientes cifrados para operaciones sensibles de una organizacion social.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/login" className="rounded-md bg-emerald-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-emerald-800">
              Entrar al dashboard
            </Link>
            <Link href="/verify/cert_demo_pasitos" className="rounded-md border border-stone-300 bg-white px-5 py-3 text-sm font-semibold text-stone-800 transition hover:bg-stone-100">
              Probar verificacion
            </Link>
          </div>
        </div>
        <div className="mt-12 grid gap-4 md:grid-cols-3">
          {[
            { title: "Certificados QR", icon: Award, text: "PDFs oficiales con validacion publica por ID unico." },
            { title: "Firmas SHA-256", icon: FileSignature, text: "Hash inmutable ligado al contenido y al directivo firmante." },
            { title: "Expedientes cifrados", icon: FolderLock, text: "AES-256-GCM y auditoria obligatoria por acceso." },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <article key={item.title} className="rounded-lg border border-stone-200 bg-white p-5 shadow-sm">
                <Icon className="h-6 w-6 text-emerald-800" />
                <h2 className="mt-4 text-base font-semibold">{item.title}</h2>
                <p className="mt-2 text-sm leading-6 text-stone-600">{item.text}</p>
              </article>
            );
          })}
        </div>
      </section>
    </main>
  );
}
