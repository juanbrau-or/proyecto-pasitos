# Flujos funcionales

## Certificado creado por ADMIN

1. ADMIN entra a `Certificados`.
2. Captura nombre, curso, calificacion, fecha de emision y vencimiento opcional.
3. El servidor construye el payload canonico.
4. Se calcula `contentHash`.
5. El servicio Python firma con GPG.
6. Se guarda el certificado y se genera PDF institucional con QR a `/verify/[id]`.
7. Se registra auditoria.

## Certificado creado por STAFF

1. STAFF entra a `Certificados`.
2. Captura nombre, curso, calificacion, fecha de emision y vencimiento opcional.
3. El servidor construye el payload canonico y calcula `contentHash`.
4. Se guarda el certificado en estado `PENDING_SIGNATURE`.
5. No se genera PDF descargable ni se muestra como valido en verificacion publica.
6. Se registra auditoria.

## Emision en lote

1. ADMIN o STAFF captura curso, fechas y estudiantes con calificacion.
2. La captura manual usa una linea por estudiante con formato `Nombre, Calificacion`.
3. La carga CSV acepta encabezados `nombre,calificacion` o `studentName,grade`.
4. La UI previsualiza registros y errores antes de emitir.
5. El servidor revalida nombres, columnas y calificaciones antes de crear registros.
6. Si el actor es ADMIN, cada certificado se firma y queda en `SIGNED`.
7. Si el actor es STAFF, cada certificado queda en `PENDING_SIGNATURE`.
8. El lote completo registra un evento adicional de auditoria.

## Firma individual y masiva de certificados

1. ADMIN revisa la seccion de certificados pendientes.
2. Puede firmar un certificado desde su fila, usar "Seleccionar todo" o seleccionar varios para firma masiva.
3. Cada certificado se procesa de forma individual contra el servicio GPG.
4. Por cada firma exitosa se guardan firma, algoritmo, fingerprint, firmante y fecha.
5. Se genera el PDF institucional firmado para cada certificado exitoso.
6. Si una firma falla, el certificado queda pendiente y se audita el error.
7. La firma masiva reporta cuantos certificados se firmaron, cuantos fallaron y errores por certificado cuando existen.

## Rechazo de certificados pendientes

1. ADMIN revisa certificados en `PENDING_SIGNATURE`.
2. Si un certificado no debe firmarse, captura motivo obligatorio y confirma rechazo.
3. El servidor valida permiso `REJECT_CERTIFICATE` y que el certificado siga pendiente.
4. El estado cambia a `REJECTED`, se guardan usuario, fecha y motivo.
5. Un certificado rechazado no genera PDF ni se considera valido en verificacion publica.
6. El rechazo exitoso o denegado se audita.

## Revocacion y eliminacion de certificados

1. ADMIN puede revocar un certificado firmado indicando motivo.
2. La revocacion cambia el estado a `REVOKED`, conserva evidencia criptografica y se audita.
3. Un certificado firmado activo no se elimina directamente.
4. Despues de revocado, ADMIN puede aplicar soft delete.
5. Los certificados eliminados no aparecen en listados activos ni en verificacion publica.

## Verificacion publica

1. Usuario PUBLICO entra a `/verify`.
2. Ingresa ID o escanea QR.
3. `/verify/[id]` consulta exactamente ese ID.
4. Si esta firmado, muestra vigente o vencido, datos visibles, calificacion, hash y firma.
5. Si esta pendiente, informa que existe pero aun no fue firmado institucionalmente.
6. Si esta rechazado, informa que no cuenta con firma institucional.
7. Si esta revocado, informa que fue revocado.
8. Si no existe o fue eliminado, muestra "No encontrado".
9. El PDF solo se descarga cuando el certificado esta firmado y disponible.

## Firma de documentos

1. STAFF o ADMIN crea documento como borrador o pendiente.
2. ADMIN revisa documentos pendientes.
3. ADMIN firma o rechaza.
4. Al firmar, el servidor manda payload canonico al servicio GPG.
5. Se persiste firma, algoritmo, llave y fecha.
6. Se registra auditoria.

## Expedientes cifrados

1. ADMIN o STAFF crea carpetas de organizacion cuando hace falta.
2. La carpeta `General` existe como destino default.
3. ADMIN o STAFF sube archivo con persona/asunto, descripcion y carpeta.
4. El servidor cifra con AES-256-GCM.
5. Se guarda el binario cifrado en almacenamiento privado.
6. Se persisten metadatos, carpeta, IV, auth tag y hash del archivo original.
7. ADMIN o STAFF puede filtrar por carpeta, mover archivos, preview y descarga desencriptada.
8. LECTOR solo ve metadatos, incluyendo carpeta.
9. ADMIN puede eliminar archivos; STAFF solo archivos que subio.
10. Los archivos eliminados quedan fuera de listados, preview y descarga.
11. Creacion de carpetas, movimientos, recuperacion y eliminacion se auditan.
