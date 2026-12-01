# Pasitos — Administrative Platform for a Non-Profit

Pasitos is an internal administrative platform built for **Pasitos**, a non-profit organization. It covers digitally signed certificates with public verification, encrypted case files, role-based access control, auditing and analytics.

It was built as a school project at Tecnológico de Monterrey (February–June 2026) by a team of four. I did most of the development, and my teammates contributed UX/UI feedback. The project received a 100/100 grade, and the organization selected it for follow-up work. We did not continue because of our professional internships, and the platform was never deployed to production.

> Most of the UI and the in-depth documentation in [`docs/`](docs/) are in Spanish, since the platform was built for a Mexican organization. A Spanish quick-start is at the [end of this file](#versión-en-español). The project's history is in [`docs/CHANGELOG.md`](docs/CHANGELOG.md).

## Features

**Certificates**
- Individual issuance with server-side validation (names, birth date, Mexican CURP, email, course dates, grade, result).
- Batch issuance from CSV with a downloadable header-only template, a client-side preview and server-side revalidation. A batch is atomic: if any row fails, no certificate is created and errors are reported per row.
- Duplicate protection: only one valid or pending certificate per person and course, both within a CSV batch and against the database.
- Two-step approval: STAFF create pending certificates, ADMIN sign them (individually or in bulk), reject them with a reason, or revoke them.
- A landscape PDF certificate (`pdf-lib`) with a QR code (`qrcode`) that links to the public verification page.
- Public verification at `/verify/[id]` using a 16-character alphanumeric ID, showing the certificate status, the signer and non-sensitive cryptographic evidence.

**GPG signing**
- A separate FastAPI service signs certificates with GnuPG (`python-gnupg`) and verifies the signatures.
- Every signature is verified immediately after signing. A certificate is stored as `SIGNED` only if its signature checks out.

**Encrypted case files**
- Files are encrypted with AES-256-GCM before they are written to disk.
- A file explorer with nested folders, breadcrumbs, search, upload, move and soft delete.
- Decrypted preview and download only for authorized roles, and every access is audited.

**Access control**
- Three internal roles, **ADMIN**, **STAFF** and **LECTOR** (read-only), plus unauthenticated public verification.
- ADMIN manages users: creation, activation and deactivation, and role changes. The system never allows removing its last active admin.

**Auditing and analytics**
- An audit log of logins, certificate lifecycle events, PDF views, file access, folder changes, denied access and user management. It is visible only to ADMIN, with aggregate charts and a collapsible event detail.
- Analytics dashboards (Recharts) over a configurable time range (days, months or years): certificates by status, by course and over time, results, and grade distribution. Only aggregates are sent to the client.

## Architecture

```mermaid
flowchart LR
    Browser["Browser<br/>(staff & public)"]

    subgraph Web["apps/web — Next.js 16 / React 19"]
        Proxy["proxy.ts<br/>session + RBAC check"]
        App["Server Components<br/>Server Actions<br/>API routes"]
    end

    subgraph Signing["services/signing — FastAPI"]
        API["/sign · /verify-signature<br/>/public-key · /fingerprint · /health"]
        GPG["GnuPG keyring<br/>(python-gnupg)"]
    end

    DB[("SQLite<br/>via Prisma")]
    Storage[("Private local storage<br/>case files: AES-256-GCM<br/>certificate PDFs")]

    Browser --> Proxy --> App
    App -- "HTTP + x-signing-token" --> API
    API --> GPG
    App --> DB
    App --> Storage
```

| Path | Description |
|---|---|
| `apps/web` | Next.js app (App Router, TypeScript, Prisma, Tailwind CSS 4, pdf-lib, qrcode, Recharts) |
| `services/signing` | FastAPI microservice that wraps GnuPG for detached signatures |
| `docker-compose.yml` | Runs the signing service with a persistent volume for the keyring |
| `docs/` | Functional, security, privacy and setup documentation (Spanish) |

## Security design

- **Detached signature over a versioned canonical payload.** Each certificate is serialized into a canonical JSON payload tagged `certificate-v2`: keys are sorted recursively, there is no whitespace, and fields are normalized. The signing service produces a detached GPG signature over the exact UTF-8 bytes. The app stores the exact signed string and its SHA-256 hash, and verification always uses that stored string instead of rebuilding it. Changing a single byte invalidates the signature (this is covered by tests).
- **AES-256-GCM for case files.** Each file gets a random 12-byte IV and a 16-byte authentication tag, and the key is derived from `ENCRYPTION_KEY` with scrypt. Tampering with the ciphertext or the tag makes decryption fail.
- **Sessions.** Sessions are an HTTP-only cookie (`SameSite=Lax`, `Secure` in production, 8-hour expiry) whose payload is signed with HMAC-SHA256. The signature is checked with a constant-time comparison, and server-side code (pages, Server Actions, API routes) re-checks in the database that the user is still active. Passwords are hashed with scrypt and a per-user salt.
- **RBAC in three layers.** A single permission matrix (`apps/web/src/lib/rbac.ts`) drives the middleware (`proxy.ts`, which guards dashboard routes and the file preview/download APIs), the UI (navigation and visible actions), and the server (Server Actions and API routes check permissions before mutating, signing or decrypting).
- **Internal signing service.** `/sign`, `/verify-signature`, `/public-key` and `/fingerprint` require a shared `x-signing-token` header when `SIGNING_SERVICE_TOKEN` is set. Only `/health` is unauthenticated.
- **Privacy-preserving public verification.** `/verify/[id]` and the PDF show only the holder's name, course, result, grade, dates, the signer and technical evidence (payload hash, algorithm, key fingerprint). The CURP, birth date, email, internal notes and the full signed payload are never exposed publicly. Deleted certificates appear as not found, and revoked or rejected ones never appear as valid.

More detail: [`docs/security.md`](docs/security.md), [`docs/privacy.md`](docs/privacy.md), [`docs/roles-and-permissions.md`](docs/roles-and-permissions.md).

## Screenshots

### Dashboard
<!-- TODO: add screenshot -->

### Certificate PDF
<!-- TODO: add screenshot -->

### Public verification page
<!-- TODO: add screenshot -->

## Getting started

Requirements: Node.js 20+, pnpm 10+, Python 3.11+ and GnuPG.

> Demo credentials and passphrases are for local development only.

1. Copy `.env.example` to `.env`. Also copy it to `apps/web/.env` if you plan to run commands from `apps/web`.
2. Install the dependencies:
   ```bash
   pnpm install
   ```
3. Start the signing service:
   ```bash
   cd services/signing
   python3 -m venv .venv
   . .venv/bin/activate
   pip install -r requirements.txt
   uvicorn app.main:app --host 127.0.0.1 --port 8001 --reload
   ```
   Alternatively: `docker compose up signing`.
4. Prepare the demo database. Start the signing service first so the seeded certificates get real signatures:
   ```bash
   pnpm --filter web db:generate
   pnpm --filter web db:push
   pnpm --filter web db:seed
   ```
5. Start the web app and open http://localhost:3000:
   ```bash
   pnpm dev
   ```

Demo users:

| Role | Email | Password |
|---|---|---|
| ADMIN | `admin1@pasitos.local` | `pasitos-admin-1` |
| STAFF | `staff1@pasitos.local` | `pasitos-staff-1` |
| LECTOR | `lector1@pasitos.local` | `pasitos-lector-1` |

Public verification lives at `/verify`. For batch issuance, a header-only template can be downloaded from `/demo/plantilla-certificados.csv`, and a CSV with fictitious data is in `docs/demo/certificados-demo.csv`.

### Subsequent runs

Once the project has been set up, start it again with:

1. In one terminal, the signing service:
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
2. In another terminal, the web app:
   ```bash
   pnpm --filter web dev
   ```

See [`docs/setup.md`](docs/setup.md) and [`docs/troubleshooting.md`](docs/troubleshooting.md) for more.

## Running the tests

**Web app (Vitest).** Unit tests for the canonical payload, certificate ID generation, RBAC rules, CSV validation and duplicate detection, and AES-256-GCM encryption:

```bash
pnpm --filter web test
pnpm --filter web lint
pnpm --filter web build
```

**Signing service (pytest).** These tests use a temporary `GNUPGHOME` and a throwaway key: sign and verify, rejection of a tampered payload, `/health`, and rejection of requests without the internal token. They require `gpg` on your `PATH`.

```bash
cd services/signing
python3 -m venv .venv
. .venv/bin/activate
pip install -r requirements-dev.txt
python -m pytest
```

There is also an end-to-end check against a running signing service and the demo database:

```bash
pnpm --filter web smoke:signing
```

---

## Versión en español

Sistema administrativo para certificados digitales, firma criptográfica GPG, expedientes cifrados con carpetas anidadas, auditoría, analítica visual y aviso de privacidad.

### Inicio rápido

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

Usuarios demo (solo para desarrollo local):

- `admin1@pasitos.local` / `pasitos-admin-1`
- `staff1@pasitos.local` / `pasitos-staff-1`
- `lector1@pasitos.local` / `pasitos-lector-1`

Los certificados usan folios alfanuméricos de 16 caracteres. La verificación pública está en `/verify`. Para carga masiva hay plantilla descargable en `/demo/plantilla-certificados.csv` y un CSV ficticio de demo en `docs/demo/certificados-demo.csv`.

Documentación principal en `docs/`.

### Inicio posterior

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
