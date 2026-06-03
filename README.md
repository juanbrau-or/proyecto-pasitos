# Pasitos Plataforma Interna

Sistema administrativo para certificados digitales, firma criptográfica GPG, expedientes cifrados con carpetas anidadas, auditoría, analítica visual y aviso de privacidad.

## Inicio rápido

1. Copia `.env.example` a `.env` y también a `apps/web/.env` si quieres ejecutar comandos desde `apps/web`.
2. Instala dependencias:
   ```bash
   pnpm install
   ```
3. Arranca el servicio de firma:
   ```bash
   cd services/signing
   python3 -m venv .venv
   . .venv/bin/activate
   pip install -r requirements.txt
   uvicorn app.main:app --host 127.0.0.1 --port 8001 --reload
   ```
4. Prepara la base demo:
   ```bash
   pnpm --filter web db:generate
   pnpm --filter web db:push
   pnpm --filter web db:seed
   ```
5. Arranca la app web:
   ```bash
   pnpm dev
   ```

Usuarios demo:

- `admin1@pasitos.local` / `pasitos-admin-1`
- `staff1@pasitos.local` / `pasitos-staff-1`
- `lector1@pasitos.local` / `pasitos-lector-1`

Los certificados nuevos usan folios alfanuméricos de 16 caracteres, sin prefijo `cert_`. La verificación pública está en `/verify`. Para carga masiva hay plantilla descargable en `/demo/plantilla-certificados.csv` y un CSV ficticio de demo en `docs/demo/certificados-demo.csv`.

Documentación principal en `docs/`.

## Inicio posterior

Una vez que ya se ha ejecutado el programa con éxito en ocasiones anteriores, puede volverse a iniciar con los siguientes comandos:

1. En una terminal, iniciar el servicio de firma:
	```bash
	cd services/signing
	source .venv/bin/activate

	SIGNING_SERVICE_TOKEN="dev-internal-token" \
	GPG_HOME="$(pwd)/data/gnupg" \
	PASITOS_GPG_NAME="Pasitos Demo Institutional Key" \
	PASITOS_GPG_EMAIL="firma@pasitos.local" \
	PASITOS_GPG_PASSPHRASE="pasitos-dev-gpg-passphrase-change-me" \
	uvicorn app.main:app --host 127.0.0.1 --port 8001 --reload
	```
2. En otra terminal arrancar la app web:
	```bash
	pnpm --filter web dev
	```


