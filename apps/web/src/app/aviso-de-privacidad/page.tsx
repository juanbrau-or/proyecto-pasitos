import Link from "next/link";

export const metadata = {
  title: "Aviso de privacidad | Pasitos",
};

export default function PrivacyNoticePage() {
  return (
    <main className="privacy-shell">
      <article className="card privacy-card">
        <p className="eyebrow">Proteccion de datos personales</p>
        <h1 className="page-title">Aviso de privacidad</h1>
        <p className="page-description">
          Esta es una plantilla de desarrollo para Pasitos y debe ser revisada por la organizacion y asesoria legal antes de usarse en produccion.
        </p>

        <section>
          <h2 className="section-title">Responsable</h2>
          <p>
            Pasitos Education & Health A.C., con domicilio pendiente de confirmar por la organizacion, es responsable del tratamiento de los datos personales
            capturados en esta plataforma administrativa.
          </p>
        </section>

        <section>
          <h2 className="section-title">Datos tratados</h2>
          <p>
            El sistema puede tratar nombre(s), apellido(s), fecha de nacimiento, CURP, correo electronico, curso, fechas de inicio y termino,
            calificacion, resultado, fecha de emision, archivos de expediente y metadatos de auditoria.
          </p>
          <p>
            CURP, fecha de nacimiento, correo y expedientes se consideran datos de cuidado especial dentro del sistema y no se muestran en la verificacion publica ni en el PDF.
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
            ADMIN y STAFF pueden consultar datos operativos segun permisos. LECTOR ve informacion limitada. La verificacion publica solo muestra datos no sensibles:
            nombre completo, curso, resultado, calificacion, fechas publicas, folio y evidencia tecnica no sensible. No se comparten datos personales con terceros desde esta version demo,
            salvo obligaciones legales o proveedores tecnicos autorizados que la organizacion documente en produccion.
          </p>
        </section>

        <section>
          <h2 className="section-title">Medidas de proteccion</h2>
          <p>
            La plataforma aplica control de acceso por roles, cookies HTTP-only, firma GPG de certificados, cifrado AES-256-GCM para expedientes,
            auditoria de operaciones sensibles, soft delete y minimizacion de datos en superficies publicas.
          </p>
        </section>

        <section>
          <h2 className="section-title">Derechos ARCO</h2>
          <p>
            Para ejercer derechos de acceso, rectificacion, cancelacion u oposicion, la organizacion debe publicar un correo o medio formal de privacidad.
            En esta plantilla demo use: privacidad@pasitos.local.
          </p>
        </section>

        <section>
          <h2 className="section-title">Cambios al aviso</h2>
          <p>
            Los cambios a este aviso se publicaran en esta misma ruta. Ultima actualizacion de plantilla: 2 de junio de 2026.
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
