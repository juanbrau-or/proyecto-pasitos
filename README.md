# Proyecto Pasitos

Plataforma de gestion segura para Pasitos: certificados digitales con QR, firma electronica, expedientes cifrados, auditoria y control de acceso por roles.

## Stack

- Next.js App Router en `apps/web`
- TypeScript estricto
- Tailwind CSS
- Prisma ORM
- PostgreSQL local con Docker
- MinIO local compatible con S3 para expedientes privados
- pnpm workspaces

## Requisitos

- Node.js 20 o superior
- pnpm
- Docker y Docker Compose

## Arranque Local Completo

Desde la raiz del repo:

```bash
pnpm install
```

Levanta PostgreSQL y MinIO:

```bash
docker compose up -d
```

Verifica contenedores:

```bash
docker compose ps
```

Sincroniza el schema Prisma con PostgreSQL:

```bash
pnpm --filter web db:push
```

Carga usuarios y datos demo:

```bash
pnpm --filter web db:seed
```

Levanta Prisma Studio:

```bash
pnpm --filter web db:studio
```

En otra terminal, levanta Next.js:

```bash
pnpm --filter web dev
```

Abre la app:

```text
http://localhost:3000
```

## URLs Locales

- App: `http://localhost:3000`
- Prisma Studio: `http://localhost:5555`
- MinIO Console: `http://localhost:9006`
- MinIO S3 API: `http://localhost:9005`
- PostgreSQL: `localhost:5432`

## Credenciales Demo

App:

```text
admin@pasitos.local / pasitos-admin
staff@pasitos.local / pasitos-staff
directora@pasitos.local / pasitos-director
```

MinIO:

```text
pasitos_minio / pasitos_minio_password
```

## Variables Locales

El entorno local usa `apps/web/.env.local` para Next.js y `apps/web/.env` para Prisma CLI.

Ambos archivos son locales y estan ignorados por Git. Deben incluir:

```env
DATABASE_URL="postgresql://pasitos:pasitos_local_password@localhost:5432/pasitos?schema=public"
S3_ENDPOINT="http://localhost:9005"
S3_REGION="us-east-1"
S3_BUCKET_NAME="pasitos-private-files"
S3_FORCE_PATH_STYLE="true"
AWS_ACCESS_KEY_ID="pasitos_minio"
AWS_SECRET_ACCESS_KEY="pasitos_minio_password"
ENCRYPTION_KEY="pasitos-local-encryption-key-032"
PASITOS_SESSION_SECRET="pasitos-local-session-secret-change-before-production"
AUTH_SECRET="pasitos-local-authjs-secret-change-before-production"
```

## Flujo De Verificacion

1. Entra a `http://localhost:3000/login`.
2. Inicia sesion como Admin o Staff.
3. Crea un certificado en `/dashboard/certificates`.
4. Revisa la tabla `Certificate` en Prisma Studio.
5. Sube un expediente en `/dashboard/files`.
6. Revisa el bucket `pasitos-private-files` en MinIO.
7. Revisa `AuditLog` en Prisma Studio.
8. Inicia sesion como Directora y firma documentos en `/dashboard/signatures`.

## Comandos Utiles

```bash
pnpm --filter web lint
pnpm --filter web build
pnpm --filter web db:push
pnpm --filter web db:seed
pnpm --filter web db:studio
pnpm --filter web dev
```

Detener infraestructura:

```bash
docker compose down
```

Detener y borrar volumenes locales:

```bash
docker compose down -v
```

## Troubleshooting

Si `pnpm --filter web ...` dice `No projects found`, revisa que `pnpm-workspace.yaml` en la raiz tenga:

```yaml
packages:
  - "apps/*"
```

Si Prisma dice `Environment variable not found: DATABASE_URL`, crea o sincroniza `apps/web/.env` con `apps/web/.env.local`.

Si el puerto `9000` esta ocupado, este proyecto ya expone MinIO en `9005` para evitar conflicto.

Si el login falla despues de `db:push`, ejecuta:

```bash
pnpm --filter web db:seed
```
