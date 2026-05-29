# Setup

## Requisitos

- Node.js 20+
- pnpm 10+
- Python 3.11+
- GnuPG instalado

## Variables

Copia la configuracion demo:

```bash
cp .env.example apps/web/.env
```

Para produccion cambia al menos:

- `AUTH_SECRET`
- `ENCRYPTION_KEY`
- `SIGNING_SERVICE_TOKEN`
- `PASITOS_GPG_PASSPHRASE`

## Instalar y preparar base

```bash
pnpm install
pnpm --filter web db:generate
pnpm --filter web db:push
pnpm --filter web db:seed
```

El proyecto demo usa SQLite en `apps/web/prisma/dev.db`. Para regenerar una base local desde cero en desarrollo:

```bash
pnpm --filter web prisma db push --force-reset
pnpm --filter web db:seed
```

Ese reset es destructivo y borra datos locales. No lo ejecutes contra una base con informacion que necesites conservar.

## Servicio de firma

```bash
cd services/signing
python3 -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8001 --reload
```

Tambien puede ejecutarse con Docker:

```bash
docker compose up signing
```

## App web

```bash
pnpm dev
```

Abre `http://localhost:3000`.

## Usuarios demo

- ADMIN: `admin1@pasitos.local` / `pasitos-admin-1`
- ADMIN: `admin2@pasitos.local` / `pasitos-admin-2`
- ADMIN: `admin3@pasitos.local` / `pasitos-admin-3`
- STAFF: `staff1@pasitos.local` / `pasitos-staff-1`
- STAFF: `staff2@pasitos.local` / `pasitos-staff-2`
- STAFF: `staff3@pasitos.local` / `pasitos-staff-3`
- LECTOR: `lector1@pasitos.local` / `pasitos-lector-1`
- LECTOR: `lector2@pasitos.local` / `pasitos-lector-2`
- LECTOR: `lector3@pasitos.local` / `pasitos-lector-3`

Estos usuarios son solo para desarrollo local/demo. Las passwords no se guardan en texto plano; el seed usa hashes `scrypt`.

## Consultar usuarios existentes

La forma recomendada desde la app es entrar como ADMIN y abrir `/dashboard/users`.

Tambien puedes usar Prisma Studio:

```bash
pnpm --filter web db:studio
```

Abre el modelo `User` para consultar usuarios, roles, estado activo y fecha de creacion. Para mas opciones consulta `docs/users.md`.

## Flujo de prueba rapido

1. Entra como STAFF y emite un certificado.
2. Abre la liga publica de verificacion.
3. Entra como ADMIN y firma un documento pendiente.
4. Sube un expediente y abre preview.
5. Entra como LECTOR para comprobar que solo ve metadatos.
6. Entra como ADMIN y revisa Auditoria.
