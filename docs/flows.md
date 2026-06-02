# Flujos funcionales

## Certificado creado por ADMIN

1. ADMIN entra a `Certificados`.
2. Captura nombre(s), apellidos, fecha de nacimiento, CURP, correo, curso, fecha de inicio, fecha de termino, calificacion, resultado y fecha de emision.
3. El servidor valida campos, normaliza CURP/correo/resultado y revisa duplicados vigentes o pendientes para esa persona y curso.
4. Define `signedAt` antes de firmar.
5. Construye `canonicalPayload` version `certificate-v2` con el registro interno completo.
6. `signAndVerifyCertificatePayload` envia ese string exacto al servicio Python.
7. El servicio Python firma bytes UTF-8 en modo GPG detached.
8. La app verifica inmediatamente la firma contra el mismo string.
9. Solo si la verificacion pasa se guarda `SIGNED`, firma, algoritmo, fingerprint, firmante, `signedAt`, `canonicalPayload` y `canonicalPayloadHash`.
10. Se genera PDF institucional con QR a `/verify/[id]`.
11. Se registra auditoria.

Si la firma o verificacion inmediata falla, no se guarda un certificado `SIGNED` invalido.

## Certificado creado por STAFF

1. STAFF captura los mismos campos.
2. El servidor valida y revisa duplicados.
3. Se guarda el certificado en estado `PENDING_SIGNATURE`.
4. No se genera PDF descargable ni se muestra como valido publicamente.
5. ADMIN puede firmarlo despues desde pendientes.

## Emision en lote

La captura manual usa una linea por certificado con 11 columnas:

```txt
nombres, apellidos, fechaNacimiento, curp, email, curso, fechaInicio, fechaTermino, calificacion, resultado, fechaEmision
```

El CSV acepta los mismos encabezados y equivalentes como `nombre`, `apellido`, `correo`, `grade`, `course`, `startDate`, `endDate` e `issueDate`.

Ejemplo:

```csv
nombres,apellidos,fechaNacimiento,curp,email,curso,fechaInicio,fechaTermino,calificacion,resultado,fechaEmision
Ana Maria,Lopez Hernandez,2001-05-18,LOHA010518MJCPRNA4,ana@example.com,Puericultura,2026-01-10,2026-03-20,95,ACREDITADO,2026-03-28
```

El cliente previsualiza errores y el servidor revalida todo antes de crear registros. Si el actor es ADMIN, cada certificado se firma; si es STAFF, queda pendiente.

## Regla anti-duplicados

El servidor bloquea creacion si encuentra otro certificado para la misma persona y curso que este:

- `SIGNED` y no vencido;
- o `PENDING_SIGNATURE`.

La identidad usa CURP + curso. Si en un caso futuro no hubiera CURP, se usa nombre(s) + apellidos + fecha de nacimiento + curso. Certificados vencidos, rechazados, revocados o eliminados no bloquean.

## Firma individual y masiva

ADMIN puede firmar uno o varios certificados pendientes. Cada certificado se procesa individualmente con el mismo helper usado por la creacion ADMIN. Los fallos se reportan sin cambiar certificados fallidos a `SIGNED`.

## Rechazo, revocacion y eliminacion

ADMIN puede rechazar certificados pendientes con motivo. Un certificado firmado activo debe revocarse antes de aplicar soft delete. La verificacion publica trata eliminados como no encontrados y revocados como no validos.

## Verificacion publica

`/verify/[id]` muestra informacion humana primero:

- nombre completo;
- estado;
- curso;
- resultado;
- calificacion;
- fecha de emision;
- periodo;
- acciones de PDF si aplica.

La seccion tecnica inicia colapsada y muestra hash, algoritmo, fingerprint, firmante y estado GPG. No muestra CURP, fecha de nacimiento, correo ni `canonicalPayload` completo.

## PDF

El PDF es horizontal, con marco morado, marca Pasitos, folio visible, nombre grande, curso destacado, periodo, resultado, calificacion, QR y nota de firma digital. No incluye CURP, fecha de nacimiento, correo ni datos de expediente.

## Expedientes seguros

1. ADMIN o STAFF entra a `Expedientes seguros`.
2. Navega desde `Inicio` por carpetas anidadas mediante breadcrumb.
3. Puede crear subcarpetas dentro de la carpeta actual si tiene permiso.
4. Puede subir archivos a la carpeta actual; el servidor cifra con AES-256-GCM.
5. ADMIN o STAFF puede mover archivos; ADMIN puede renombrar, mover y eliminar carpetas vacias.
6. LECTOR navega carpetas y ve metadatos, pero no descarga ni previsualiza contenido desencriptado.
7. Preview, descarga, subida, movimientos, eliminaciones y accesos denegados se auditan.

## Analitica y auditoria

Analitica permite elegir ultimo mes, 3 meses, 6 meses, ultimo ano o todo. Las graficas son agregadas y no exponen datos sensibles.

Auditoria muestra primero graficas por estado, accion, recurso y tiempo. El detalle completo esta dentro de `Ver detalle de eventos` y permite filtros por estado, accion y recurso.
