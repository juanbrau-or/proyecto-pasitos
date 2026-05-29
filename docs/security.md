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

Los certificados y documentos no usan solo un hash interno. La app crea un payload canonico, calcula `contentHash` y solicita una firma GPG detached al servicio Python con `python-gnupg`.

En certificados, `buildCertificateCanonicalPayload` es la fuente de verdad para reconstruir el payload firmado. La misma serializacion se usa al firmar y verificar. `calculateCertificateContentHash` deriva la huella desde el contenido canonico sin incluir la firma.

En certificados, el payload canonico incluye:

- ID;
- nombre;
- curso;
- calificacion normalizada entre 0 y 100 con maximo 2 decimales;
- fecha de emision;
- vencimiento;
- `contentHash`.

Se guarda:

- payload verificable indirectamente por los campos persistidos;
- `contentHash`;
- firma ASCII-armored;
- algoritmo;
- fingerprint de llave;
- usuario firmante;
- fecha de firma.

La serializacion es determinista: llaves ordenadas, fechas ISO, calificacion normalizada, `expiresAt: null` cuando no hay vencimiento y sin campos volatiles como `signedAt` o la propia firma.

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
- hash de contenido inconsistente;
- firma ausente;
- certificado pendiente/rechazado/revocado;
- servicio GPG no disponible.

Si el servicio GPG no responde, la UI no reporta "firma invalida"; reporta "firma no verificable" para no confundir indisponibilidad operativa con una firma incorrecta.

STAFF puede crear certificados, pero no puede firmarlos. Esos registros quedan en `PENDING_SIGNATURE` y no se consideran validos publicamente. Solo ADMIN puede disparar la firma GPG, tanto individual como masiva.

ADMIN tambien puede rechazar certificados pendientes con motivo obligatorio. El estado `REJECTED` conserva trazabilidad interna, no genera PDF y se muestra publicamente como certificado sin firma institucional.

Un certificado firmado activo no se elimina directamente porque el PDF y la firma pueden haber circulado fuera del sistema. El flujo seguro es revocar primero con motivo y despues aplicar soft delete si se creo por error. La verificacion publica trata los certificados eliminados como no encontrados, pero la auditoria conserva la trazabilidad interna.

La ruta de PDF acepta `disposition=inline` para vista en navegador y `disposition=attachment` para descarga. Solo entrega PDF cuando el certificado esta firmado y no esta pendiente, rechazado, revocado ni eliminado.

## Seeds y firmas demo

Los seeds no deben guardar firmas falsas en certificados marcados como `SIGNED`. Si el servicio GPG esta disponible, el seed crea certificados firmados reales. Si no esta disponible, los ejemplos que requerian firma se dejan como `PENDING_SIGNATURE` en vez de simular una firma. Esto evita falsos errores de "firma GPG no valida" en la verificacion publica.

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
