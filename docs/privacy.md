# Privacidad y datos personales

## Ruta pública

La app expone `/aviso-de-privacidad` como plantilla funcional de aviso de privacidad para México. Es una plantilla de desarrollo: Pasitos debe revisarla con asesoría legal antes de producción.

## Marco de referencia

La plantilla se alinea con la Ley Federal de Protección de Datos Personales en Posesión de los Particulares y sus principios generales: información al titular, finalidad, control de acceso, minimización y medios para derechos ARCO.

Fuentes de referencia:

- Cámara de Diputados, Ley Federal de Protección de Datos Personales en Posesión de los Particulares: `https://www.diputados.gob.mx/LeyesBiblio/pdf/LFPDPPP.pdf`
- Relación de reformas de la ley: `https://www.diputados.gob.mx/LeyesBiblio/ref/lfpdppp.htm`
- ABC del aviso de privacidad del INAI: `https://home.inai.org.mx/?page_id=3448`

## Datos tratados

El sistema puede tratar:

- nombre(s);
- apellido(s);
- fecha de nacimiento;
- CURP;
- correo electrónico;
- curso;
- fecha de inicio;
- fecha de término;
- calificación;
- resultado;
- fecha de emisión;
- archivos de expediente;
- metadatos de auditoría.

## Datos sensibles o de cuidado especial

CURP, fecha de nacimiento, correo electrónico y expedientes no se muestran en superficies públicas.

El payload canónico firmado puede contener esos datos para proteger la integridad interna del certificado, pero `/verify/[id]` no lo imprime.

## Superficies públicas

La verificación pública y el PDF muestran:

- nombre completo;
- curso;
- resultado;
- calificación;
- fecha de emisión;
- periodo;
- folio;
- QR o URL;
- hash/fingerprint/firmante sin datos personales sensibles.

No muestran:

- CURP;
- fecha de nacimiento;
- correo;
- contenido de expediente;
- payload canónico completo.

La página pública de verificación solo muestra **Ver PDF**. La descarga directa se mantiene en la plataforma interna autenticada.

## Controles de privacidad por diseño

- RBAC en UI, proxy y servidor.
- Expedientes cifrados con AES-256-GCM.
- Auditoría de lectura, preview, descarga, movimientos y eliminaciones.
- Soft delete para certificados y expedientes.
- Analítica agregada sin datos personales.
- Auditoría visible solo para ADMIN.
- LECTOR con datos internos reducidos.

## Producción

Antes de producción, confirmar:

- identidad y domicilio legal del responsable;
- correo o medio formal para derechos ARCO;
- transferencias o encargados reales;
- plazos de conservación;
- texto final del aviso;
- políticas internas para revocación, eliminación y acceso a expedientes.
