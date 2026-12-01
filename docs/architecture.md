# Arquitectura

## Vista general

El proyecto es un monorepo simple:

- `apps/web`: aplicación Next.js con Prisma.
- `services/signing`: servicio FastAPI para firma GPG usando `python-gnupg`.
- `storage/private`: almacenamiento local privado demo para PDFs y archivos cifrados.
- `docs`: documentación funcional, técnica y de seguridad.

## Aplicación web

La app web implementa:

- autenticación con cookie HTTP-only firmada con HMAC;
- RBAC centralizado;
- server actions para mutaciones;
- rutas API para descargas y previews autorizados;
- Prisma como capa de persistencia;
- generación de PDFs con `pdf-lib`;
- QR de verificación con `qrcode`;
- cifrado AES-256-GCM para expedientes;
- explorador de expedientes con carpetas anidadas;
- parsing CSV local para emisión masiva;
- gráficas con `recharts`;
- aviso público de privacidad.

La firma institucional se aplica solo a certificados. No hay un módulo genérico de documentos firmados, lo que mantiene acotada la superficie criptográfica y el flujo de la organización.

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

`studentName` guarda el nombre completo para listados y verificación.

Los folios se generan con `generateCertificateId()`: 16 caracteres alfanuméricos tomados de un alfabeto sin caracteres ambiguos (sin `I`, `O`, `0` ni `1`). La función verifica colisión contra la base antes de crear el certificado.

El payload canónico es versión `certificate-v2`. Incluye el registro interno completo y se persiste como string exacto firmado. La verificación criptográfica usa ese string persistido, no reconstruye el payload como fuente principal.

La generación de PDF usa helpers de ajuste de texto para envolver, reducir tamaño y truncar con puntos suspensivos cuando un bloque excede el ancho disponible.

## Expedientes

`SecureFolder` tiene relación autorreferencial:

- `parentId`;
- `parent`;
- `children`.

La carpeta `folder_general` funciona como raíz visual `Inicio`. Las carpetas usan soft delete; la eliminación solo se permite si no contienen archivos activos ni subcarpetas activas. `SecureFile.folderId` apunta a la carpeta actual del archivo.

## Analítica y auditoría

La analítica prepara agregados en servidor y envía datos no sensibles a componentes cliente de Recharts. El filtro de periodo recibe cantidad y unidad (`days`, `months`, `years`) desde query params.

Las gráficas usan leyendas humanas para estados, resultados, acciones, recursos y roles. La auditoría sigue visible solo para ADMIN y separa gráficas agregadas del detalle completo, que inicia colapsado.
