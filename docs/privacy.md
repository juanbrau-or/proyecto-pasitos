# Privacidad y datos personales

## Ruta publica

La app expone `/aviso-de-privacidad` como plantilla funcional de aviso de privacidad para Mexico. Es una plantilla de desarrollo: Pasitos debe revisarla con asesoria legal antes de produccion.

## Marco de referencia

La plantilla se alinea con la Ley Federal de Proteccion de Datos Personales en Posesion de los Particulares y sus principios generales: informacion al titular, finalidad, control de acceso, minimizacion y medios para derechos ARCO.

Fuentes de referencia:

- Camara de Diputados, Ley Federal de Proteccion de Datos Personales en Posesion de los Particulares: `https://www.diputados.gob.mx/LeyesBiblio/pdf/LFPDPPP.pdf`
- Relacion de reformas de la ley: `https://www.diputados.gob.mx/LeyesBiblio/ref/lfpdppp.htm`
- ABC del aviso de privacidad del INAI: `https://home.inai.org.mx/?page_id=3448`

## Datos tratados

El sistema puede tratar:

- nombre(s);
- apellido(s);
- fecha de nacimiento;
- CURP;
- correo electronico;
- curso;
- fecha de inicio;
- fecha de termino;
- calificacion;
- resultado;
- fecha de emision;
- archivos de expediente;
- metadatos de auditoria.

## Datos sensibles o de cuidado especial

CURP, fecha de nacimiento, correo electronico y expedientes no se muestran en superficies publicas.

El payload canonico firmado puede contener esos datos para proteger la integridad interna del certificado, pero `/verify/[id]` no lo imprime.

## Superficies publicas

La verificacion publica y el PDF muestran:

- nombre completo;
- curso;
- resultado;
- calificacion;
- fecha de emision;
- periodo;
- folio;
- QR o URL;
- hash/fingerprint/firmante sin datos personales sensibles.

No muestran:

- CURP;
- fecha de nacimiento;
- correo;
- contenido de expediente;
- payload canonico completo.

## Controles de privacidad por diseno

- RBAC en UI, proxy y servidor.
- Expedientes cifrados con AES-256-GCM.
- Auditoria de lectura, preview, descarga, movimientos y eliminaciones.
- Soft delete para certificados y expedientes.
- Analitica agregada sin datos personales.
- Auditoria visible solo para ADMIN.
- LECTOR con datos internos reducidos.

## Produccion

Antes de produccion, confirmar:

- identidad y domicilio legal del responsable;
- correo o medio formal para derechos ARCO;
- transferencias o encargados reales;
- plazos de conservacion;
- texto final del aviso;
- politicas internas para revocacion, eliminacion y acceso a expedientes.
