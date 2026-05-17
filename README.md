# Pasitos

Pasitos es una plataforma administrativa segura para una organizacion social. Centraliza tres flujos sensibles que normalmente viven dispersos en hojas de calculo, archivos locales y procesos manuales:

- **Gestion segura de expedientes:** resguardo de archivos sensibles con cifrado y auditoria.
- **Certificados verificables:** emision de PDFs institucionales con QR y validacion publica.
- **Firma electronica criptografica:** firma de documentos institucionales mediante hashes SHA-256 inmutables.

El repositorio esta preparado para desarrollo local con PostgreSQL y MinIO mediante Docker, autenticacion con Auth.js, persistencia con Prisma y una aplicacion web Next.js en `apps/web`.

## Stack Tecnologico

| Capa | Tecnologia | Uso |
| --- | --- | --- |
| Framework | Next.js App Router | Rutas publicas, dashboard protegido, Server Components, Server Actions y Route Handlers |
| Lenguaje | TypeScript estricto | Tipado de entidades, acciones, servicios y contratos de datos |
| UI | Tailwind CSS + lucide-react | Dashboard responsivo, formularios, skeletons, iconografia y estados visuales |
| Monorepo | pnpm workspaces | Aislamiento del paquete `web` y comandos reproducibles con `--filter web` |
| Base de datos | PostgreSQL | Persistencia relacional para usuarios, certificados, documentos, expedientes y auditoria |
| ORM | Prisma | Schema tipado, Prisma Client, seeds y sincronizacion local |
| Almacenamiento | MinIO compatible con S3 | Bucket privado local para PDFs y expedientes cifrados |
| Seguridad | Auth.js v5 + PrismaAdapter | Autenticacion por credenciales, cookies seguras y RBAC por rol |
| Criptografia | Node Crypto + Web Crypto | Hashes SHA-256, contrasenas con scrypt y cifrado AES-256-GCM |

## Requisitos Previos

Versiones recomendadas:

- **Node.js:** 20 LTS o superior.
- **pnpm:** 10 o superior.
- **Docker:** Docker Engine reciente o Docker Desktop.
- **Windows:** usar WSL2 con Docker Desktop integrado al distro donde corre el repo.

Verifica tu entorno:

```bash
node --version
pnpm --version
docker --version
docker compose version
```

## Arranque Rapido

Todos los comandos se ejecutan desde la raiz del repositorio.

1. Instala dependencias:

```bash
pnpm install
```

2. Levanta PostgreSQL y MinIO:

```bash
docker compose up -d
```

3. Verifica servicios:

```bash
docker compose ps
```

4. Sincroniza el schema Prisma con PostgreSQL:

```bash
pnpm --filter web db:push
```

5. Carga usuarios y datos demo:

```bash
pnpm --filter web db:seed
```

6. Levanta la app:

```bash
pnpm --filter web dev
```

7. Abre el navegador:

```text
http://localhost:3000
```

Opcional: abre Prisma Studio para inspeccionar tablas:

```bash
pnpm --filter web db:studio
```

## URLs Locales

| Servicio | URL |
| --- | --- |
| Aplicacion web | `http://localhost:3000` |
| Prisma Studio | `http://localhost:5555` |
| MinIO Console | `http://localhost:9006` |
| MinIO S3 API | `http://localhost:9005` |
| PostgreSQL | `localhost:5432` |

## Credenciales de Prueba

| Sistema | Rol | Usuario | Contrasena |
| --- | --- | --- | --- |
| Pasitos | ADMIN | `admin@pasitos.local` | `pasitos-admin` |
| Pasitos | STAFF | `staff@pasitos.local` | `pasitos-staff` |
| Pasitos | DIRECTOR | `directora@pasitos.local` | `pasitos-director` |
| MinIO | Root local | `pasitos_minio` | `pasitos_minio_password` |

## Variables Locales

Next.js lee `apps/web/.env.local`. Prisma CLI lee `apps/web/.env`. En desarrollo local ambos archivos deben contener las mismas variables relevantes:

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

Los archivos `.env` y `.env.local` son locales y no deben subirse al repositorio.

## Mapa del Repositorio

```text
.
├── docker-compose.yml              # PostgreSQL, MinIO y creacion automatica del bucket privado
├── pnpm-workspace.yaml             # Workspace raiz: incluye apps/*
├── docs/
│   ├── architecture.md             # Diseno tecnico, seguridad, datos y criptografia
│   ├── product.md                  # Roles, reglas de negocio y flujos de producto
└── apps/
    └── web/
        ├── prisma/
        │   ├── schema.prisma       # Modelos User, Certificate, Document, SecureFile, AuditLog y Auth.js
        │   └── seed.mjs            # Usuarios demo y datos iniciales
        ├── src/
        │   ├── app/
        │   │   ├── api/            # Route Handlers: Auth.js y descarga de certificados
        │   │   ├── actions/        # Server Actions por modulo: certificados y firmas
        │   │   ├── dashboard/      # Rutas protegidas por Auth.js y RBAC
        │   │   ├── login/          # Login con Credentials Provider
        │   │   └── verify/         # Validacion publica de certificados por QR
        │   ├── components/
        │   │   ├── features/       # Componentes cliente por dominio
        │   │   ├── layout/         # Shell del dashboard y navegacion
        │   │   └── ui/             # Primitivos visuales compartidos
        │   ├── lib/
        │   │   ├── analytics.ts    # Agregaciones de metricas en PostgreSQL
        │   │   ├── certificates.ts # Motor PDF, QR y URLs firmadas
        │   │   ├── crypto.ts       # Hashing y utilidades criptograficas
        │   │   ├── db/             # Prisma Client y repositorios con degradacion limpia
        │   │   ├── signatures.ts   # Hash criptografico de firma electronica
        │   │   └── storage.ts      # S3/MinIO, cifrado y presigned URLs
        │   ├── types/              # Tipos globales, roles y extensiones de Auth.js
        │   ├── auth.ts             # Configuracion principal de Auth.js con PrismaAdapter
        │   ├── auth.config.ts      # Configuracion edge-safe para middleware
        │   └── middleware.ts       # Perimetro RBAC para /dashboard/*
        └── package.json
```

## Comandos Frecuentes

```bash
pnpm --filter web dev
pnpm --filter web lint
pnpm --filter web build
pnpm --filter web db:push
pnpm --filter web db:seed
pnpm --filter web db:studio
```

Detener servicios:

```bash
docker compose down
```

Detener servicios y borrar volumenes locales:

```bash
docker compose down -v
```

## Smoke Test Recomendado

1. Entra como `admin@pasitos.local`.
2. Emite un certificado en `/dashboard/certificates`.
3. Verifica que exista en Prisma Studio y en MinIO.
4. Abre `/verify/[id]` y descarga el PDF mediante URL firmada.
5. Entra como `directora@pasitos.local`.
6. Firma un documento en `/dashboard/signatures`.
7. Revisa `AuditLog` en Prisma Studio.
8. Entra a `/dashboard/analytics` como ADMIN o DIRECTOR.

## Troubleshooting

Si `pnpm --filter web ...` imprime `No projects found`, revisa que la raiz tenga:

```yaml
packages:
  - "apps/*"
```

Si Prisma no encuentra `DATABASE_URL`, sincroniza `apps/web/.env` con `apps/web/.env.local`.

Si MinIO no levanta por conflicto de puertos, este repo ya usa `9005` para la API y `9006` para la consola.

Si el login falla despues de recrear la base:

```bash
pnpm --filter web db:seed
```
