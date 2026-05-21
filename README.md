# Pasitos Plataforma Interna

Sistema administrativo para certificados digitales, firma criptografica GPG, expedientes cifrados, auditoria y analitica basica.

## Inicio rapido

1. Copia `.env.example` a `.env` y tambien a `apps/web/.env` si quieres ejecutar comandos desde `apps/web`.
2. Instala dependencias:
   ```bash
   pnpm install
   ```
3. Prepara la base demo:
   ```bash
   pnpm db:generate
   pnpm db:push
   pnpm db:seed
   ```
4. Arranca el servicio de firma:
   ```bash
   cd services/signing
   python3 -m venv .venv
   . .venv/bin/activate
   pip install -r requirements.txt
   uvicorn app.main:app --host 127.0.0.1 --port 8001 --reload
   ```
5. Arranca la app web:
   ```bash
   pnpm dev
   ```

Usuarios demo:

- `admin@pasitos.local` / `Pasitos2026!`
- `staff@pasitos.local` / `Pasitos2026!`
- `lector@pasitos.local` / `Pasitos2026!`

Documentacion principal en `docs/`.
