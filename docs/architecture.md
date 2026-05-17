# Arquitectura Tecnica de Pasitos

Este documento describe las decisiones de diseno relevantes para ingenieros senior, revisores de seguridad y responsables de operacion. El sistema esta construido como una aplicacion Next.js App Router en `apps/web`, con PostgreSQL, Prisma, Auth.js, S3/MinIO y servicios server-only para logica sensible.

## Vista General

Pasitos separa responsabilidades en cuatro capas:

1. **Presentacion:** Server Components y componentes cliente aislados para interactividad puntual.
2. **Acciones y rutas:** Server Actions para mutaciones y Route Handlers para endpoints controlados.
3. **Dominio:** servicios en `src/lib/` para certificados, firmas, almacenamiento, auditoria y analitica.
4. **Persistencia:** Prisma Client contra PostgreSQL y MinIO compatible con S3 para objetos privados.

```text
Browser
  -> Next.js App Router
  -> Middleware Auth.js RBAC
  -> Server Components / Server Actions
  -> Servicios server-only en src/lib
  -> Prisma/PostgreSQL + MinIO/S3
```

## Persistencia y Resiliencia

### PostgreSQL con Prisma

El schema relacional vive en `apps/web/prisma/schema.prisma`. Las tablas principales son:

- `users`: usuarios internos con `role`, `passwordHash`, estado activo y campos requeridos por Auth.js.
- `certificates`: certificados emitidos con `qrCodeUrl` y `pdfStorageKey`.
- `documents`: documentos institucionales con estado `PENDING` o `SIGNED`.
- `secure_files`: metadata de expedientes cifrados y storage keys.
- `audit_logs`: bitacora de seguridad y operaciones sensibles.
- `accounts`, `sessions`, `verification_tokens`: modelos compatibles con PrismaAdapter de Auth.js.

### Graceful Degradation

Los repositorios en `src/lib/db/repositories.ts` implementan un patron de **Graceful Degradation**. La ruta principal usa Prisma; si `DATABASE_URL` no existe o Prisma falla, el repositorio responde con datos semilla en memoria para mantener el render del servidor vivo.

Este patron evita que una caida temporal de la base tumbe completamente el dashboard durante desarrollo o demos. La degradacion no sustituye persistencia productiva: en produccion debe monitorearse y tratarse como incidente.

El flujo conceptual es:

```text
consulta del dashboard
  -> repositorio Prisma
  -> si Postgres responde: datos reales
  -> si Postgres falla: fallback en memoria + log en servidor
```

### MinIO/S3

`src/lib/storage.ts` usa AWS SDK v3 contra un bucket privado. En local el backend apunta a MinIO por `S3_ENDPOINT=http://localhost:9005`. En produccion puede apuntar a S3 real, siempre que se mantenga el bucket privado y credenciales con minimo privilegio.

## Seguridad: Auth.js v5 y RBAC

### Auth.js

Auth.js v5 esta configurado en:

- `src/auth.ts`: configuracion completa con `PrismaAdapter`, `CredentialsProvider`, callbacks y exports `auth`, `signIn`, `signOut`.
- `src/auth.config.ts`: configuracion edge-safe para middleware.
- `src/app/api/auth/[...nextauth]/route.ts`: Route Handler oficial.
- `src/types/next-auth.d.ts`: extension tipada de `Session`, `User` y `JWT` con `role`.

El login usa `CredentialsProvider`. La contrasena se compara con `scrypt` y `timingSafeEqual` mediante `src/lib/crypto.ts`.

### Sesion y Tokens

El flujo usa estrategia JWT de Auth.js para credenciales. Auth.js gestiona cookies HttpOnly con `SameSite=Strict` y `Secure` en produccion. El token contiene el `id` y `role` del usuario; el callback `session` transfiere esos campos a `session.user`.

Aunque existen modelos `Session` por compatibilidad con PrismaAdapter, el proveedor de credenciales de Auth.js trabaja con JWT como estrategia compatible. La identidad y roles siguen persistidos en PostgreSQL.

### RBAC Perimetral

`src/middleware.ts` protege todo `/dashboard/:path*`. Las reglas por ruta son:

- `/dashboard/analytics`: `ADMIN`, `DIRECTOR`
- `/dashboard/certificates`: `ADMIN`, `STAFF`
- `/dashboard/signatures`: `DIRECTOR`
- `/dashboard/files`: `ADMIN`, `STAFF`, `DIRECTOR`

Si no hay sesion, el usuario va a `/login?next=...`. Si hay sesion pero rol insuficiente, va a `/dashboard?access=denied`.

### RBAC en Servidor

El middleware no es la unica barrera. Las Server Actions y Server Components llaman `requireSession()` o `auth()` en servidor para validar el rol antes de ejecutar operaciones sensibles. Esto protege contra invocaciones directas a acciones o endpoints.

Ejemplos:

- Emision de certificados: `ADMIN` o `STAFF`.
- Firma electronica: exclusivamente `DIRECTOR`.
- Analitica: `ADMIN` o `DIRECTOR`.
- Expedientes: roles internos autenticados.

## Criptografia Aplicada

### Firma Electronica

El modulo de firmas vive en `src/lib/signatures.ts` y `src/app/actions/signatures.ts`.

La funcion de hash aplica SHA-256 sobre una concatenacion deterministica:

```text
documentId | content | directorId | signedAt.toISOString() | ENCRYPTION_KEY
```

Formalmente:

```text
signatureHash = SHA256(
  document.id + "|" +
  document.content + "|" +
  director.id + "|" +
  timestampISO + "|" +
  systemSecret
)
```

Propiedades:

- Cambiar el contenido altera el hash.
- Cambiar el firmante altera el hash.
- Cambiar el timestamp altera el hash.
- El secreto del sistema reduce ataques de precomputacion sobre documentos previsibles.

La transaccion Prisma de firma:

1. Verifica que el documento exista.
2. Verifica estado `PENDING`.
3. Genera `signatureHash`.
4. Actualiza estado a `SIGNED`.
5. Guarda `signedAt` y `signedByDirectorId`.
6. Crea `AuditLog` con accion `SIGN_DOCUMENT` y estado `SUCCESS`.

### Expedientes Seguros

El modulo `src/lib/storage.ts` cifra contenido sensible con `aes-256-gcm`. GCM provee confidencialidad e integridad autenticada.

Componentes persistidos:

- `storageKey`: ruta privada del objeto en S3/MinIO.
- `ivBase64`: vector de inicializacion de 12 bytes.
- `authTagBase64`: etiqueta de autenticacion GCM.
- `encryptedMetadataBase64`: metadata no publica asociada al expediente.

La llave se deriva desde `ENCRYPTION_KEY` con `scryptSync`, usando una sal fija de aplicacion para desarrollo local. En produccion debe usarse una llave robusta administrada por un gestor de secretos.

### Valet Key Pattern

El sistema no expone objetos publicos. Para descargas usa **Presigned URLs** con expiracion maxima de 15 minutos.

Flujo:

```text
usuario autorizado
  -> Server Action / Server Component
  -> valida Auth.js + RBAC
  -> genera URL firmada con AWS SDK
  -> navegador descarga directo desde S3/MinIO
```

Ventajas:

- El bucket permanece privado.
- El backend no transmite archivos grandes si no es necesario.
- La URL expira rapidamente.
- El acceso queda auditado antes de emitir la URL.

Este patron se usa en expedientes y en descarga publica de PDFs oficiales de certificados.

## Certificados Digitales

El motor vive en `src/lib/certificates.ts`.

Proceso:

1. Genera UUIDv4 para el certificado.
2. Calcula URL publica `/verify/[id]`.
3. Genera QR PNG con `qrcode`.
4. Genera PDF institucional con `pdf-lib`.
5. Sube PDF al bucket privado.
6. Guarda `pdfStorageKey` en `Certificate`.
7. Registra `CREATE_CERTIFICATE` en `AuditLog`.

La ruta `/verify/[id]` es publica y no esta protegida por middleware. Solo muestra datos necesarios para validar autenticidad: alumno, curso, fecha e identificador.

## Analitica y Optimizacion de Datos

`src/lib/analytics.ts` ejecuta agregaciones en PostgreSQL mediante Prisma para evitar descargar arreglos completos a memoria de Next.js.

Consultas usadas:

- `count()` para totales de expedientes y certificados.
- `groupBy()` para documentos por estado.
- `groupBy()` para logs por estado.
- `queryRaw` con `date_trunc('month', "issueDate")` para serie mensual de certificados.

Esto desplaza el trabajo pesado al motor relacional, que esta optimizado para agregaciones e indices. La UI recibe un snapshot pequeño:

```text
KPIs + serie mensual + porcentajes de cumplimiento
```

Si una consulta falla, el servicio devuelve un snapshot vacio con ceros y registra el error en servidor, evitando pantallas en blanco.

## Runtime y Boundaries

- Las funciones que usan `crypto`, Prisma o AWS SDK se marcan con `server-only`.
- El middleware usa una configuracion Auth.js edge-safe sin importar Prisma ni Node Crypto.
- Los componentes cliente son hojas aisladas: botones de firma, formularios interactivos y copiar hash.
- Las rutas publicas no importan helpers de sesion salvo que sea estrictamente necesario.

## Consideraciones de Produccion

Antes de produccion:

- Cambiar `AUTH_SECRET` y `ENCRYPTION_KEY`.
- Usar S3 real o MinIO endurecido con TLS.
- Habilitar backups de PostgreSQL.
- Rotar credenciales AWS/S3.
- Configurar monitoreo de errores en Server Actions y Route Handlers.
- Asegurar HTTPS para cookies `Secure`.
- Revisar politicas de retencion de `AuditLog`.
