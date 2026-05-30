# Seguridad

## Autenticacion

La autenticacion usa una cookie HTTP-only con payload firmado por HMAC-SHA256. El payload contiene usuario, rol y expiracion. El servidor consulta la base de datos para confirmar que el usuario siga activo.

Variable critica:

```env
AUTH_SECRET="secreto-largo"
```

## Control de acceso

RBAC se valida en tres capas:

- middleware para bloquear rutas del dashboard y APIs sensibles;
- UI para ocultar acciones no permitidas;
- server actions y rutas API para validar antes de mutar o desencriptar.

## Firma criptografica

Los certificados y documentos no usan solo un hash interno. La app crea un payload canonico y solicita una firma GPG detached al servicio Python con `python-gnupg`.

### Diagnostico del bug de firma invalida

La causa probable de los falsos "GPG no valido" era que la app firmaba un payload reconstruible, pero luego verificaba otro payload reconstruido desde campos de base. En particular, fechas, decimales, `contentHash` y metadatos de firma podian serializarse distinto o calcularse despues de la firma. Tambien era posible tener seeds `SIGNED` sin evidencia GPG real si el servicio no estaba disponible.

La correccion es persistir el payload exacto firmado y verificar siempre contra ese string, no contra una reconstruccion tentativa.

El caso `signature bad` al crear desde la UI como ADMIN tambien podia ocurrir si el servicio Python firmaba por una ruta de texto distinta a la ruta usada para verificar. El contrato actual evita esa divergencia: la app manda un string canonico, Python firma exactamente sus bytes UTF-8 con firma GPG detached y la verificacion inmediata usa el mismo string. El servicio reporta `mode`, `payloadHash`, `payloadBytes`, fingerprint y estado GPG para comparar rapidamente lo firmado contra lo verificado.

### Payload canonico de certificados

En certificados, `buildCertificateCanonicalPayload` es la fuente de verdad para construir el payload firmado. Antes de firmar, el servidor define `signedAt`, lo incluye en el payload y persiste exactamente el mismo string en `canonicalPayload`.

El payload canonico firmado incluye:

- ID;
- nombre;
- curso;
- calificacion normalizada como string con dos decimales;
- fecha de emision;
- vencimiento;
- `createdByUserId`;
- `signedByUserId`;
- `signedAt`;
- version de payload.

No incluye campos mutables como `status`, `updatedAt`, `revokedAt`, `deletedAt`, motivos administrativos ni la propia firma. La revocacion o el vencimiento son estados administrativos y no invalidan criptograficamente la firma original.

Se guarda:

- `canonicalPayload`, el string exacto enviado a GPG;
- `canonicalPayloadHash`, SHA-256 de `canonicalPayload`;
- `contentHash`, usado como huella visible y alineado con el payload firmado cuando el certificado esta `SIGNED`;
- firma ASCII-armored;
- algoritmo;
- fingerprint de llave;
- usuario firmante;
- fecha de firma.

La serializacion es deterministica: JSON estable, llaves ordenadas, fechas ISO, `expiresAt: null` cuando no hay vencimiento y calificacion con dos decimales.

### Regla de verificacion

Para un certificado firmado, la app:

1. lee `canonicalPayload`;
2. recalcula `SHA-256(canonicalPayload)` y lo compara con `canonicalPayloadHash`;
3. verifica la firma GPG detached contra los bytes UTF-8 de `canonicalPayload`;
4. muestra firma valida solo si GPG confirma la firma.

Si falta `canonicalPayload`, la UI reporta certificado heredado o evidencia incompleta, no "firma invalida".

## Certificados

El certificado se valida por ID real. `/verify/[id]` busca el identificador solicitado y muestra:

- valido;
- vencido;
- pendiente de firma;
- rechazado;
- revocado;
- no encontrado;
- evidencia criptografica.

La vista publica separa informacion humana de detalles tecnicos. La tarjeta principal muestra estado, persona, curso, calificacion, emision y vencimiento. La seccion colapsada `Mas informacion tecnica y criptografica` muestra hash, algoritmo, firma, firmante, fingerprint, estado interno y motivos de rechazo o revocacion cuando aplica.

La verificacion GPG distingue estos casos:

- firma valida;
- firma invalida;
- hash de payload canonico inconsistente;
- firma ausente;
- certificado heredado sin payload firmado;
- certificado pendiente/rechazado/revocado;
- servicio GPG no disponible.

Si el servicio GPG no responde, la UI no reporta "firma invalida"; reporta "firma no verificable" para no confundir indisponibilidad operativa con una firma incorrecta.

STAFF puede crear certificados, pero no puede firmarlos. Esos registros quedan en `PENDING_SIGNATURE` y no se consideran validos publicamente. Solo ADMIN puede disparar la firma GPG, tanto individual como masiva.

ADMIN tambien puede rechazar certificados pendientes con motivo obligatorio. El estado `REJECTED` conserva trazabilidad interna, no genera PDF y se muestra publicamente como certificado sin firma institucional.

Un certificado firmado activo no se elimina directamente porque el PDF y la firma pueden haber circulado fuera del sistema. El flujo seguro es revocar primero con motivo y despues aplicar soft delete si se creo por error. La verificacion publica trata los certificados eliminados como no encontrados, pero la auditoria conserva la trazabilidad interna.

La ruta de PDF acepta `disposition=inline` para vista en navegador y `disposition=attachment` para descarga. Solo entrega PDF cuando el certificado esta firmado y no esta pendiente, rechazado, revocado ni eliminado.

## Seeds y firmas demo

Los seeds no deben guardar firmas falsas en certificados marcados como `SIGNED`. Si el servicio GPG esta disponible, el seed crea certificados firmados reales. Si no esta disponible, los ejemplos que requerian firma se dejan como `PENDING_SIGNATURE` en vez de simular una firma. Esto evita falsos errores de "firma GPG no valida" en la verificacion publica.

El smoke `pnpm --filter web smoke:signing` no valida solo datos seed: crea un certificado por el flujo ADMIN real, crea otro como STAFF, lo firma despues como ADMIN y verifica ambos contra GPG antes de limpiar los registros.

## Expedientes cifrados

Los archivos se cifran antes de almacenarse con:

- AES-256-GCM;
- IV aleatorio de 12 bytes;
- auth tag persistido;
- llave derivada con `scrypt` desde `ENCRYPTION_KEY`.

Los expedientes tienen carpeta (`SecureFolder`) y una carpeta default `General`. La carpeta forma parte de los metadatos visibles para roles internos.

ADMIN y STAFF pueden preview/descarga desencriptada. LECTOR solo ve metadatos. Las rutas API de preview/descarga validan permiso antes de leer el objeto cifrado, ignoran archivos con `deletedAt` y desencriptan en memoria solo para la respuesta autorizada.

La eliminacion de expedientes usa soft delete de metadatos y elimina el objeto cifrado del storage privado cuando esta disponible. ADMIN puede eliminar cualquier expediente; STAFF solo puede eliminar expedientes que subio. Un expediente eliminado no aparece en listados normales ni puede previsualizarse o descargarse.

## Auditoria

Se auditan operaciones sensibles:

- login exitoso o denegado;
- emision de certificados;
- emision en lote;
- firma individual y masiva de certificados;
- rechazo de certificados pendientes;
- revocacion y eliminacion de certificados;
- visualizacion inline y descarga de PDF de certificados;
- creacion, firma y rechazo de documentos;
- creacion de carpetas de expedientes;
- movimiento de expedientes entre carpetas;
- subida, preview y descarga de expedientes;
- eliminacion de expedientes cifrados;
- accesos denegados;
- lectura de analitica y auditoria.

La auditoria solo es visible para ADMIN.
