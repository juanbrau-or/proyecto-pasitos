# Flujos funcionales

## Certificado creado por ADMIN

1. ADMIN entra a `Certificados`.
2. Captura nombre(s), apellidos, fecha de nacimiento, CURP, correo, curso, fecha de inicio del curso, vencimiento opcional del certificado, calificación, resultado y observaciones opcionales.
3. El servidor valida campos, normaliza CURP/correo/resultado, asigna la fecha de emisión automáticamente y revisa duplicados vigentes o pendientes para esa persona y curso.
4. Genera un folio alfanumérico de 16 caracteres con verificación de colisión.
5. Define `signedAt` antes de firmar.
6. Construye `canonicalPayload` versión `certificate-v2` con el registro interno completo.
7. `signAndVerifyCertificatePayload` envía ese string exacto al servicio Python.
8. El servicio Python firma bytes UTF-8 en modo GPG detached.
9. La app verifica inmediatamente la firma contra el mismo string.
10. Solo si la verificación pasa se guarda `SIGNED`, firma, algoritmo, fingerprint, firmante, `signedAt`, `canonicalPayload` y `canonicalPayloadHash`.
11. Se genera PDF institucional con QR a `/verify/[id]`.
12. Se registra auditoría.

Si la firma o verificación inmediata falla, no se guarda un certificado `SIGNED` inválido.

## Certificado creado por STAFF

1. STAFF captura los mismos campos.
2. El servidor valida y revisa duplicados.
3. Se guarda el certificado en estado `PENDING_SIGNATURE`.
4. No se genera PDF descargable ni se muestra como válido públicamente.
5. ADMIN puede firmarlo después desde pendientes.

## Emisión en lote

La captura manual usa una línea por certificado con 10 u 11 columnas:

```txt
nombres, apellidos, fechaNacimiento, curp, email, curso, fechaInicio, fechaVencimiento, calificacion, resultado, observaciones
```

El CSV acepta los mismos encabezados y equivalentes como `nombre`, `apellido`, `correo`, `grade`, `course`, `startDate` y `expiresAt`. Si un CSV viejo trae `fechaEmision`, se ignora con advertencia porque la emisión se asigna en servidor.

El formato oficial con encabezados es:

```csv
nombres,apellidos,fechaNacimiento,curp,email,curso,fechaInicio,fechaVencimiento,calificacion,resultado,observaciones
```

La primera fila de encabezados se detecta e ignora automáticamente en la previsualización y en la revalidación del servidor. También se acepta CSV sin encabezados si conserva ese orden. `fechaVencimiento` puede quedar vacía y se interpreta como certificado sin vencimiento. `observaciones` puede quedar vacía, debe ser breve y no debe contener comas.

El cliente previsualiza errores y el servidor revalida todo antes de crear registros. El lote es atómico para errores de validación y duplicados: si una fila falla, no se crea ningún certificado y la UI muestra errores por fila. Si el actor es ADMIN, cada certificado se firma; si es STAFF, queda pendiente.

La interfaz de carga ofrece una plantilla descargable en `/demo/plantilla-certificados.csv`. Para demos existe `docs/demo/certificados-demo.csv` con datos ficticios.

## Búsqueda y paginación

La sección interna de certificados tiene búsqueda server-side por folio, persona, curso, estado y resultado. ADMIN y STAFF también pueden buscar por CURP y correo; LECTOR no usa esos campos.

La paginación permite elegir 5, 10, 20 o 50 certificados por página y conserva búsqueda/filtros en query params.

El listado principal muestra folio, persona, curso, resultado/calificación, estado, emisión/vencimiento, datos internos autorizados, creador/firma y acciones. La huella criptográfica no aparece en esta tabla; se conserva para verificación técnica, PDF y flujos criptográficos.

## Rechazo, revocación y eliminación

ADMIN puede rechazar certificados pendientes con motivo. Un certificado firmado activo debe revocarse antes de aplicar soft delete.

La eliminación de certificados requiere una sola casilla, **Confirmo eliminar este certificado**, y después muestra un modal final con **Cancelar** y **Eliminar**. Solo al elegir **Eliminar** se ejecuta el soft delete auditado. La verificación pública trata eliminados como no encontrados y revocados como no válidos.

## Verificación pública

`/verify/[id]` muestra información humana primero:

- nombre completo;
- estado;
- curso;
- resultado;
- calificación;
- fecha de emisión;
- inicio del curso;
- vencimiento del certificado si aplica;
- acción **Ver PDF** si aplica.

La sección técnica inicia colapsada y muestra hash, algoritmo, fingerprint, firmante y estado GPG. No muestra CURP, fecha de nacimiento, correo ni `canonicalPayload` completo. La página pública no muestra botón separado de **Descargar PDF**.

## PDF

El PDF es horizontal, con marco morado, marca Pasitos, folio visible, nombre destacado, curso, inicio del curso, vencimiento del certificado, resultado, calificación, QR y nota de firma digital. No incluye CURP, fecha de nacimiento, correo, observaciones ni datos de expediente.

Los textos largos se ajustan con helpers de PDF para evitar desbordes.

## Expedientes seguros

1. ADMIN o STAFF entra a `Expedientes seguros`.
2. Ve primero las acciones principales: nueva carpeta, subir archivo y resumen de carpeta actual.
3. Navega desde `Inicio` por carpetas anidadas mediante breadcrumb.
4. Puede crear subcarpetas dentro de la carpeta actual si tiene permiso.
5. Puede subir archivos a la carpeta actual; el servidor cifra con AES-256-GCM.
6. ADMIN o STAFF puede mover archivos; ADMIN puede renombrar, mover y eliminar carpetas vacías.
7. LECTOR navega carpetas y ve metadatos, pero no descarga ni previsualiza contenido desencriptado.
8. Preview, descarga, subida, movimientos, eliminaciones y accesos denegados se auditan.

## Analítica y auditoría

Analítica permite elegir un periodo flexible con cantidad y unidad:

```txt
Últimos [30] [días]
Últimos [6] [meses]
Últimos [1] [años]
```

Las gráficas son agregadas y no exponen datos sensibles. Incluyen certificados por estado, certificados por curso, resultado por curso, certificados en el tiempo, resultados y calificaciones por rango. Las leyendas usan etiquetas humanas en formato de frase, por ejemplo `Pendiente de firma`, `Acreditado` y `Denegado`.

Auditoría muestra gráficas por estado, acción, recurso y tiempo. El detalle completo está dentro de `Ver detalle de eventos` y permite filtros por estado, acción y recurso.
