# Flujos funcionales

## Certificado creado por ADMIN

1. ADMIN entra a `Certificados`.
2. Captura nombre, curso, calificacion, fecha de emision y vencimiento opcional.
3. El servidor define `signedAt` antes de firmar.
4. Construye `canonicalPayload` con `buildCertificateCanonicalPayload`.
5. Calcula `canonicalPayloadHash`.
6. `signAndVerifyCertificatePayload` envia ese string exacto al servicio Python.
7. El servicio Python firma sus bytes UTF-8 en modo GPG detached.
8. La app verifica inmediatamente la firma contra el mismo string, hash y longitud en bytes.
9. Solo si la verificacion pasa se guarda `SIGNED`, firma, algoritmo, fingerprint, firmante, `signedAt`, `canonicalPayload` y `canonicalPayloadHash`.
10. Se genera PDF institucional con QR a `/verify/[id]`.
11. Se registra auditoria.

Si la firma o la verificacion inmediata falla, la accion falla y no se guarda un certificado `SIGNED` invalido.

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
4. Para cada certificado se define `signedAt`, se construye y persiste el payload firmado exacto.
5. Por cada firma exitosa se usa el mismo helper `signAndVerifyCertificatePayload` que usa la creacion por ADMIN.
6. Se genera el PDF institucional firmado para cada certificado exitoso.
7. Si una firma falla, el certificado queda pendiente y se audita el error.
8. La firma masiva reporta cuantos certificados se firmaron, cuantos fallaron y errores por certificado cuando existen.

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
4. La primera tarjeta muestra una lectura simple: persona, estado, curso, calificacion, emision, vencimiento y mensaje de confianza.
5. Si esta firmado y vigente, muestra "Certificado valido y vigente" y la firma institucional como valida cuando GPG confirma la firma.
6. Si esta firmado pero vencido, muestra "Certificado firmado, pero vencido"; la firma puede seguir siendo valida aunque la constancia ya no este vigente.
7. Si esta pendiente, informa que existe pero aun no fue firmado institucionalmente.
8. Si esta rechazado, informa que no cuenta con firma institucional valida.
9. Si esta revocado, informa que fue revocado.
10. Si no existe o fue eliminado, muestra "No encontrado".
11. La seccion `Mas informacion tecnica y criptografica` inicia colapsada y contiene ID, huella, payload firmado, hash del payload, algoritmo, firma, firmante, llave, estado GPG y estado interno.
12. `Ver PDF` abre el certificado inline en otra pestana; `Descargar PDF` fuerza descarga.
13. El PDF solo se ofrece cuando el certificado esta firmado y no esta pendiente, rechazado, revocado ni eliminado. Si esta vencido pero firmado, se puede consultar el PDF con el estado vencido visible en la pagina.
14. Si el servicio GPG no esta disponible, la pagina muestra "firma no verificable" en lugar de marcarla como invalida.
15. Si falta `canonicalPayload`, la pagina muestra que la evidencia criptografica esta incompleta o es heredada.

## Formularios con Server Actions

Los formularios que usan una funcion en `action` dejan que React/Next configure `method` y `encType`. En particular, la emision CSV sigue enviando `FormData`, pero no declara manualmente `encType="multipart/form-data"` para evitar warnings de React.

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
