# Pasitos Web

Aplicacion Next.js de Pasitos. Este paquete vive dentro del monorepo y debe ejecutarse con pnpm usando el filtro `web`.

## Desarrollo Local

Desde la raiz del repo:

```bash
docker compose up -d
pnpm --filter web db:push
pnpm --filter web db:seed
pnpm --filter web dev
```

Abre:

```text
http://localhost:3000
```

## Servicios Locales

- PostgreSQL: `localhost:5432`
- MinIO S3 API: `http://localhost:9005`
- MinIO Console: `http://localhost:9006`
- Prisma Studio: `http://localhost:5555`

## Prisma

Sincronizar schema:

```bash
pnpm --filter web db:push
```

Cargar datos demo:

```bash
pnpm --filter web db:seed
```

Abrir Studio:

```bash
pnpm --filter web db:studio
```

## Variables

Next.js lee `apps/web/.env.local`. Prisma CLI lee `apps/web/.env`.

Para desarrollo local ambos deben contener:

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

## Usuarios Demo

```text
admin@pasitos.local / pasitos-admin
staff@pasitos.local / pasitos-staff
directora@pasitos.local / pasitos-director
```

## Validacion Manual

- Certificados: `/dashboard/certificates`
- Firma directiva: `/dashboard/signatures`
- Expedientes cifrados: `/dashboard/files`
- Verificacion publica demo: `/verify/cert_demo_pasitos`

## Checks

```bash
pnpm --filter web lint
pnpm --filter web build
```
