# Setup

## Requisitos

- Node.js 20+
- pnpm 10+
- Python 3.11+
- GnuPG instalado

## Variables

Copia la configuración demo:

```bash
cp .env.example apps/web/.env
```

Para producción cambia al menos:

- `AUTH_SECRET`
- `ENCRYPTION_KEY`
- `SIGNING_SERVICE_TOKEN`
- `PASITOS_GPG_PASSPHRASE`
- `GNUPGHOME` o `GPG_HOME`, apuntando a un directorio persistente y protegido para el keyring GPG.

## Instalar y preparar base

```bash
pnpm install
pnpm --filter web db:generate
pnpm --filter web db:push
pnpm --filter web db:seed
```

Para que los certificados demo firmados, vencidos y revocados tengan firmas GPG reales, inicia el servicio de firma antes de ejecutar `db:seed`. Si el servicio no está disponible, el seed no crea firmas falsas: esos certificados quedan pendientes de firma.

El proyecto demo usa SQLite en `apps/web/prisma/dev.db`. Para regenerar una base local desde cero en desarrollo:

```bash
pnpm --filter web exec prisma db push --force-reset
pnpm --filter web db:seed
```

Ese reset es destructivo y borra datos locales. No lo ejecutes contra una base con información que necesites conservar.

Si existen datos viejos con folios `cert_`, regenera la base local demo:

```bash
rm -f apps/web/prisma/dev.db apps/web/prisma/dev.db-journal
pnpm --filter web db:push
pnpm --filter web db:seed
```

Secuencia recomendada después de cambios de schema:

```bash
pnpm --filter web db:generate
pnpm --filter web db:push
pnpm --filter web db:seed
```

## Servicio de firma

```bash
cd services/signing
python3 -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8001 --reload
```

El servicio usa `GNUPGHOME` o `GPG_HOME`. En desarrollo local, el default estable es `services/signing/data/gnupg` cuando se arranca desde `services/signing`. No borres esa carpeta si quieres conservar la misma llave demo entre reinicios.

La passphrase demo default del keyring local es:

```txt
pasitos-dev-gpg-passphrase-change-me
```

Cámbiala para entornos reales. Si cambias o regeneras la llave GPG local, resetea la base demo y vuelve a ejecutar seed para que los certificados firmados sean verificables con la llave actual.

Health check y fingerprint:

```bash
curl http://127.0.0.1:8001/health
curl -H "x-signing-token: dev-internal-token" http://127.0.0.1:8001/fingerprint
```

También puede ejecutarse con Docker:

```bash
docker compose up signing
```

Docker monta el volumen `signing-data` en `/data`, por lo que el keyring GPG demo persiste entre reinicios del contenedor.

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

Estos usuarios son solo para desarrollo local/demo. Las contraseñas no se guardan en texto plano; el seed usa hashes `scrypt`.

## Consultar usuarios existentes

La forma recomendada desde la app es entrar como ADMIN y abrir `/dashboard/users`.

También puedes usar Prisma Studio:

```bash
pnpm --filter web db:studio
```

Abre el modelo `User` para consultar usuarios, roles, estado activo y fecha de creación. Para más opciones consulta `docs/users.md`.

## Flujo de prueba rápido

1. Entra como STAFF y emite un certificado.
2. Abre la liga pública de verificación.
3. Entra como ADMIN y firma el certificado pendiente.
4. En `/verify/[id]`, revisa la tarjeta principal y abre `Más información técnica y criptográfica`.
5. Usa `Ver PDF` para abrirlo inline. En la plataforma interna, usa `Descargar PDF` para forzar descarga.
6. Sube un expediente dentro de una subcarpeta y abre vista previa.
7. Entra como LECTOR para comprobar que solo ve metadatos.
8. Entra como ADMIN y revisa Analítica y Auditoría.
9. Abre `/dashboard/analytics?amount=30&unit=days` y luego prueba meses/años.
10. Revoca un certificado firmado y prueba la eliminación: una sola casilla debe habilitar el botón y el modal final debe permitir cancelar o eliminar.
11. Cambia el rol de un usuario demo desde `/dashboard/users`.
12. Abre `/aviso-de-privacidad`.

Si la verificación pública muestra "firma no verificable", confirma que `services/signing` esté corriendo, que `SIGNING_SERVICE_URL` apunte al puerto correcto y que `SIGNING_SERVICE_TOKEN` coincida entre la app web y el servicio.

## CSV demo para certificados

En emisión en lote, la pestaña **Carga CSV** permite descargar una plantilla pública:

```txt
/demo/plantilla-certificados.csv
```

La copia de documentación está en `docs/demo/plantilla-certificados.csv` y contiene solo encabezados. Para una demo funcional puedes usar `docs/demo/certificados-demo.csv`, que incluye registros ficticios con el formato:

```csv
nombres,apellidos,fechaNacimiento,curp,email,curso,fechaInicio,fechaVencimiento,calificacion,resultado,observaciones
```

El CSV oficial usa encabezados, fechas `YYYY-MM-DD`, calificación de 0 a 100 con máximo 2 decimales y resultado `ACREDITADO`, `NO_ACREDITADO` o `PENDIENTE`. La fila de encabezados se ignora automáticamente al previsualizar y al emitir en servidor. `fechaVencimiento` puede quedar vacía para crear un certificado sin vencimiento. `observaciones` puede quedar vacía, debe ser breve y no debe contener comas. La fecha de emisión no se captura en CSV ni formulario; se asigna automáticamente en el servidor. No uses datos reales en demos.

El CSV demo usa personas y cursos ficticios distintos a los certificados del seed para evitar errores de duplicado inmediatamente después de `db:seed`.

## Diagnosticar certificados

Para revisar la evidencia GPG de un certificado:

```bash
pnpm --filter web verify:certificate <folio-de-16-caracteres>
```

El script muestra estado, `signedAt`, firmante, hash persistido del payload, hash recalculado, existencia de firma, fingerprint y resultado de GPG. Los folios nuevos tienen 16 caracteres alfanuméricos y no usan el prefijo `cert_`.

Smoke test demo:

```bash
pnpm --filter web smoke:signing
```

El smoke usa las mismas funciones que la UI: crea un certificado como ADMIN con firma inmediata, crea otro como STAFF, lo firma como ADMIN y verifica ambos con GPG. Requiere que el servicio de firma esté activo y limpia los certificados creados al terminar.
