# Arquitectura

## Vista general

El proyecto es un monorepo simple:

- `apps/web`: aplicacion Next.js con Prisma.
- `services/signing`: servicio FastAPI para firma GPG usando `python-gnupg`.
- `apps/web/.pasitos-storage/private`: almacenamiento local privado demo para PDFs generados y archivos cifrados.
- `docs`: documentacion funcional, tecnica y de seguridad.

## Aplicacion web

La app web implementa:

- autenticacion con cookie HTTP-only firmada con HMAC;
- RBAC centralizado;
- server actions para mutaciones;
- rutas API para descargas y previews autorizados;
- Prisma como capa de persistencia;
- generacion de PDFs con `pdf-lib`;
- QR de verificacion con `qrcode`;
- cifrado AES-256-GCM para expedientes;
- carpetas internas para organizar expedientes cifrados.
- parsing CSV local para emision masiva de certificados sin dependencia externa.
- verificacion publica con tarjeta principal, detalles tecnicos colapsados y PDF inline/attachment.

## Servicio de firma

`services/signing` expone endpoints internos:

- `POST /sign`
- `POST /verify-signature`
- `GET /public-key`
- `GET /health`
- `GET /fingerprint`

El servicio genera una llave GPG de desarrollo si no existe una llave secreta configurada. En produccion se debe montar un `GNUPGHOME` persistente y proteger la passphrase.

`POST /sign` y `POST /verify-signature` reciben `payload` como string exacto. El servicio no reserializa objetos JSON ni normaliza contenido: firma los bytes UTF-8 de ese string en modo detached y verifica la firma contra los mismos bytes. Las respuestas de diagnostico incluyen modo de firma, hash SHA-256 del payload, longitud en bytes, fingerprint y estado GPG.

## Integracion

La app web llama al servicio de firma mediante `SIGNING_SERVICE_URL` y envia `SIGNING_SERVICE_TOKEN` en `x-signing-token`. Los payloads se serializan de forma canonica antes de firmar o verificar, y se envian al servicio como texto ya canonico.

Para certificados, la app centraliza la serializacion en `buildCertificateCanonicalPayload`. El payload firmado exacto se persiste en `Certificate.canonicalPayload` y su SHA-256 en `Certificate.canonicalPayloadHash`. La verificacion usa ese string persistido, no una reconstruccion, y distingue firma invalida, payload heredado incompleto y servicio GPG no disponible.

## Persistencia

La configuracion demo usa SQLite para facilitar instalacion local:

```env
DATABASE_URL="file:./dev.db"
```

El schema esta en `apps/web/prisma/schema.prisma`.

Los modelos principales para este cambio son:

- `Certificate`, con estados `PENDING_SIGNATURE`, `SIGNED`, `REJECTED`, `REVOKED` y `DELETED` por soft delete.
- `Certificate.canonicalPayload` y `Certificate.canonicalPayloadHash`, para verificar firmas contra el payload exacto firmado.
- `Certificate.grade` usa `Decimal @default(0)` en SQLite para permitir `db push` sobre bases demo existentes; la aplicacion lo valida como campo requerido entre 0 y 100 con maximo 2 decimales.
- `Certificate` tambien registra `REJECTED` con `rejectedAt`, `rejectedByUserId` y `rejectionReason` para certificados pendientes que ADMIN decide no firmar.
- `SecureFolder`, para carpetas de expedientes.
- `SecureFile`, relacionado con `SecureFolder` y con soft delete auditado.
