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
pnpm db:generate
pnpm db:push
pnpm db:seed
```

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

- ADMIN: `admin@pasitos.local` / `Pasitos2026!`
- STAFF: `staff@pasitos.local` / `Pasitos2026!`
- LECTOR: `lector@pasitos.local` / `Pasitos2026!`

## Flujo de prueba rapido

1. Entra como STAFF y emite un certificado.
2. Abre la liga publica de verificacion.
3. Entra como ADMIN y firma un documento pendiente.
4. Sube un expediente y abre preview.
5. Entra como LECTOR para comprobar que solo ve metadatos.
6. Entra como ADMIN y revisa Auditoria.
