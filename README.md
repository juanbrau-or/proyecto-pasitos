# Pasitos Plataforma Interna

Sistema administrativo para certificados digitales, firma criptografica GPG, expedientes cifrados con carpetas anidadas, auditoria, analitica visual y aviso de privacidad.

## Inicio rapido

1. Copia `.env.example` a `.env` y tambien a `apps/web/.env` si quieres ejecutar comandos desde `apps/web`.
2. Instala dependencias:
   ```bash
   pnpm install
   ```
3. Prepara la base demo:
   ```bash
   pnpm --filter web db:generate
   pnpm --filter web db:push
   pnpm --filter web db:seed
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

- `admin1@pasitos.local` / `pasitos-admin-1`
- `staff1@pasitos.local` / `pasitos-staff-1`
- `lector1@pasitos.local` / `pasitos-lector-1`

Documentacion principal en `docs/`.
