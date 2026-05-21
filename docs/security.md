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

Se guarda:

- payload verificable indirectamente por los campos persistidos;
- `contentHash`;
- firma ASCII-armored;
- algoritmo;
- fingerprint de llave;
- usuario firmante;
- fecha de firma.

## Certificados

El certificado se valida por ID real. `/verify/[id]` busca el identificador solicitado y muestra:

- valido;
- vencido;
- no encontrado;
- evidencia criptografica.

## Expedientes cifrados

Los archivos se cifran antes de almacenarse con:

- AES-256-GCM;
- IV aleatorio de 12 bytes;
- auth tag persistido;
- llave derivada con `scrypt` desde `ENCRYPTION_KEY`.

ADMIN y STAFF pueden preview/descarga desencriptada. LECTOR solo ve metadatos.

## Auditoria

Se auditan operaciones sensibles:

- login exitoso o denegado;
- emision de certificados;
- emision en lote;
- creacion, firma y rechazo de documentos;
- subida, preview y descarga de expedientes;
- accesos denegados;
- lectura de analitica y auditoria.

La auditoria solo es visible para ADMIN.
