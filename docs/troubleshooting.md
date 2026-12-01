# Troubleshooting

## Firma no verificable

Si `/verify/[id]` muestra que la firma no es verificable, revisa:

1. El servicio de firma debe estar activo en `SIGNING_SERVICE_URL`.
2. `SIGNING_SERVICE_TOKEN` debe coincidir entre la app web y el servicio.
3. `GNUPGHOME` o `GPG_HOME` debe apuntar al mismo keyring usado al firmar.
4. El certificado debe tener `canonicalPayload`, `canonicalPayloadHash` y `signature`.

Comandos útiles:

```bash
curl http://127.0.0.1:8001/health
curl -H "x-signing-token: dev-internal-token" http://127.0.0.1:8001/fingerprint
pnpm --filter web verify:certificate <folio-de-16-caracteres>
```

## Firma inválida

Una firma inválida significa que GPG pudo verificar, pero la firma no corresponde al `canonicalPayload` persistido. Ese certificado no debe considerarse válido.

No confundas este caso con:

- certificado vencido: la firma puede ser válida aunque la vigencia haya terminado;
- certificado pendiente: todavía no tiene firma institucional;
- certificado revocado: la firma original puede existir, pero el estado administrativo ya no es válido;
- servicio GPG caído: la firma no pudo verificarse en vivo.

Si el error aparece al crear un certificado como ADMIN y el log dice `signature bad`, revisa el diagnóstico que acompaña a la excepción:

- `mode` debe ser `detached`;
- `payloadHash` debe coincidir entre firma, verificación y hash local;
- `payloadBytes` debe coincidir entre firma, verificación y longitud local;
- el fingerprint debe corresponder a la llave del `GNUPGHOME` activo.

Si modificaste el servicio de firma, reinícialo para que la app web no use una instancia anterior. Después ejecuta:

```bash
pnpm --filter web smoke:signing
```

Ese smoke reproduce el flujo de UI: firma inmediata de ADMIN, certificado pendiente creado por STAFF y firma posterior por ADMIN.

## Certificado firmado sin payload

Si un certificado `SIGNED` no tiene `canonicalPayload`, la base local no corresponde al esquema actual. En desarrollo, regenera datos:

```bash
pnpm --filter web db:generate
pnpm --filter web db:push
pnpm --filter web db:seed
```

Para reset destructivo local:

```bash
pnpm --filter web exec prisma db push --force-reset
pnpm --filter web db:seed
```

No ejecutes reset destructivo contra datos que necesites conservar.

## Llave GPG demo

La llave demo vive en `services/signing/data/gnupg` al ejecutar el servicio localmente desde `services/signing`, o en el volumen Docker `signing-data`. Si borras ese directorio o volumen, el servicio generará otra llave y las firmas antiguas dejarán de verificarse con esa instancia.

La passphrase demo default esperada por el servicio es:

```txt
pasitos-dev-gpg-passphrase-change-me
```

Si GPG devuelve `GPG detached signing failed` al firmar, revisa que el servicio esté usando la misma passphrase con la que se generó el keyring. El servicio usa `--pinentry-mode loopback` para firma no interactiva.

Si cambias passphrase, fingerprint, `GNUPGHOME` o regeneras la llave demo, resetea la base local:

```bash
pnpm --filter web exec prisma db push --force-reset
pnpm --filter web db:seed
```

Luego verifica:

```bash
pnpm --filter web smoke:signing
```

## Duplicados de certificados

Si al crear un certificado aparece el aviso de duplicado, busca un certificado `SIGNED` vigente o `PENDING_SIGNATURE` con la misma CURP y curso. Para corregir datos, primero revoca o rechaza el certificado anterior. Certificados vencidos, revocados, rechazados o eliminados no bloquean una nueva emisión.

En emisión por CSV, los duplicados se muestran por fila antes de crear certificados. Ejemplo:

```txt
Fila 4: Ya existe un certificado vigente o pendiente para Ana Lopez en el curso Puericultura.
```

Los duplicados se reportan como errores de validación en el formulario; el lote no se emite parcialmente.

## Errores de CSV

El CSV oficial es:

```csv
nombres,apellidos,fechaNacimiento,curp,email,curso,fechaInicio,fechaVencimiento,calificacion,resultado,observaciones
```

Revisa estos puntos si el lote no se emite:

- `fechaEmision` no forma parte del formato; si el CSV la incluye, se ignora.
- `fechaVencimiento` puede quedar vacía, pero si se llena debe ser igual o posterior a `fechaInicio`.
- Las observaciones son opcionales, máximo 250 caracteres y sin comas.
- CURP debe tener formato mexicano de 18 caracteres.
- Email, fecha de nacimiento, calificación y resultado se validan por fila.
- Si hay cualquier error de validación o duplicado, el lote no crea certificados parcialmente.

## PDF con traslapes

El bloque inferior derecho del PDF reserva un área fija para QR, folio, URL y aviso de privacidad. Si ves traslapes después de modificar textos institucionales, revisa las constantes `verificationBox` en `apps/web/src/lib/certificate-pdf.ts` y conserva margen interno suficiente para folios alfanuméricos de 16 caracteres.
