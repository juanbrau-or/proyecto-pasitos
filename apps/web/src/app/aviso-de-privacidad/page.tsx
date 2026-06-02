import Link from "next/link";

export const metadata = {
  title: "Aviso de privacidad | Pasitos",
};

export default function PrivacyNoticePage() {
  return (
    <main className="privacy-shell">
      <article className="card privacy-card">
        <p className="eyebrow">Protección de datos personales</p>
        <h1 className="page-title">Aviso de privacidad</h1>
        <p className="page-description">
          Esta es una plantilla de desarrollo para Pasitos y debe ser revisada por la organización y asesoría legal antes de usarse en producción.
        </p>

        <section>
          <h2 className="section-title">Responsable</h2>
          <p>
            Pasitos Education & Health A.C., con domicilio pendiente de confirmar por la organización, es responsable del tratamiento de los datos personales
            capturados en esta plataforma administrativa.
          </p>
        </section>

        <section>
          <h2 className="section-title">Datos tratados</h2>
          <p>
            El sistema puede tratar nombre(s), apellido(s), fecha de nacimiento, CURP, correo electrónico, curso, fechas de inicio y término,
            calificación, resultado, fecha de emisión, archivos de expediente y metadatos de auditoría.
          </p>
          <p>
            CURP, fecha de nacimiento, correo y expedientes se consideran datos de cuidado especial dentro del sistema y no se muestran en la verificación pública ni en el PDF.
          </p>
        </section>

        <section>
          <h2 className="section-title">Finalidades</h2>
          <p>
            Los datos se usan para emitir y verificar certificados, administrar expedientes cifrados, controlar permisos por rol, atender solicitudes internas,
            auditar accesos y proteger la integridad de registros firmados digitalmente.
          </p>
        </section>

        <section>
          <h2 className="section-title">Acceso y transferencias</h2>
          <p>
            Las cuentas internas pueden consultar datos operativos según permisos. La verificación pública solo muestra datos no sensibles:
            nombre completo, curso, resultado, calificación, fechas públicas, folio y evidencia técnica no sensible. No se comparten datos personales con terceros desde esta versión demo,
            salvo obligaciones legales o proveedores técnicos autorizados que la organización documente en producción.
          </p>
        </section>

        <section>
          <h2 className="section-title">Medidas de protección</h2>
          <p>
            La plataforma aplica control de acceso por roles, cookies HTTP-only, firma GPG de certificados, cifrado AES-256-GCM para expedientes,
            auditoría de operaciones sensibles, soft delete y minimización de datos en superficies públicas.
          </p>
        </section>

        <section>
          <h2 className="section-title">Derechos ARCO</h2>
          <p>
            Para ejercer derechos de acceso, rectificación, cancelación u oposición, la organización debe publicar un correo o medio formal de privacidad.
            En esta plantilla demo use: privacidad@pasitos.local.
          </p>
        </section>

        <section>
          <h2 className="section-title">Cambios al aviso</h2>
          <p>
            Los cambios a este aviso se publicarán en esta misma ruta. Última actualización de plantilla: 2 de junio de 2026.
          </p>
        </section>

        <div className="button-row" style={{ marginTop: 20 }}>
          <Link className="button" href="/">Inicio</Link>
          <Link className="outline-button" href="/verify">Verificar certificado</Link>
        </div>
      </article>
    </main>
  );
}
