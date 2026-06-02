# Arquitectura

## Vista general

El proyecto es un monorepo simple:

- `apps/web`: aplicacion Next.js con Prisma.
- `services/signing`: servicio FastAPI para firma GPG usando `python-gnupg`.
- `storage/private`: almacenamiento local privado demo para PDFs y archivos cifrados.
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
- explorador de expedientes con carpetas anidadas;
- parsing CSV local para emision masiva;
- graficas con `recharts`;
- aviso publico de privacidad.

El modulo de documentos/firma institucional separado fue eliminado. No se elimina el servicio de firma porque certificados lo usan.

## Servicio de firma

`services/signing` expone endpoints internos:

- `POST /sign`
- `POST /verify-signature`
- `GET /public-key`
- `GET /health`
- `GET /fingerprint`

El servicio firma bytes UTF-8 exactos en modo detached. Usa `--pinentry-mode loopback` para que GPG pueda firmar con passphrase en procesos no interactivos. El default demo de passphrase coincide con `.env.example`: `pasitos-dev-gpg-passphrase-change-me`.

## Certificados

`Certificate` guarda los campos internos:

- `firstName`, `lastName`, `birthDate`, `curp`, `email`;
- `course`, `courseStartDate`, `courseEndDate`;
- `grade`, `result`, `issueDate`, `expiresAt`;
- evidencia GPG: `canonicalPayload`, `canonicalPayloadHash`, `signature`, `signatureAlgorithm`, `signingKeyId`, `signedByUserId`, `signedAt`.

`studentName` se conserva como nombre completo para listados, verificacion y compatibilidad.

El payload canonico es version `certificate-v2`. Incluye el registro interno completo y se persiste como string exacto firmado. La verificacion criptografica usa ese string persistido, no reconstruye el payload como fuente principal.

## Expedientes

`SecureFolder` tiene relacion autorreferencial:

- `parentId`;
- `parent`;
- `children`.

La carpeta `folder_general` funciona como raiz visual `Inicio`. Las carpetas usan soft delete; la eliminacion solo se permite si no contienen archivos activos ni subcarpetas activas. `SecureFile.folderId` apunta a la carpeta actual del archivo.

## Analitica y auditoria

La analitica prepara agregados en servidor y envia datos no sensibles a componentes cliente de Recharts. La auditoria sigue visible solo para ADMIN y separa graficas agregadas del detalle completo, que inicia colapsado.
