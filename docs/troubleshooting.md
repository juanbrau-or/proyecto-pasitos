# Troubleshooting

## Firma no verificable

Si `/verify/[id]` muestra que la firma no es verificable, revisa:

1. El servicio de firma debe estar activo en `SIGNING_SERVICE_URL`.
2. `SIGNING_SERVICE_TOKEN` debe coincidir entre la app web y el servicio.
3. `GNUPGHOME` o `GPG_HOME` debe apuntar al mismo keyring usado al firmar.
4. El certificado debe tener `canonicalPayload`, `canonicalPayloadHash` y `signature`.

Comandos utiles:

```bash
curl http://127.0.0.1:8001/health
curl -H "x-signing-token: dev-internal-token" http://127.0.0.1:8001/fingerprint
pnpm --filter web verify:certificate cert_demo_vigente_ana
```

## Firma invalida

Una firma invalida significa que GPG pudo verificar, pero la firma no corresponde al `canonicalPayload` persistido. Ese certificado no debe considerarse valido.

No confundas este caso con:

- certificado vencido: la firma puede ser valida aunque la vigencia haya terminado;
- certificado pendiente: todavia no tiene firma institucional;
- certificado revocado: la firma original puede existir, pero el estado administrativo ya no es valido;
- servicio GPG caido: la firma no pudo verificarse en vivo.

Si el error aparece al crear un certificado como ADMIN y el log dice `signature bad`, revisa el diagnostico que acompana a la excepcion:

- `mode` debe ser `detached`;
- `payloadHash` debe coincidir entre firma, verificacion y hash local;
- `payloadBytes` debe coincidir entre firma, verificacion y longitud local;
- el fingerprint debe corresponder a la llave del `GNUPGHOME` activo.

Reinicia el servicio de firma despues de cambiar `services/signing/app/main.py`, porque la app web puede seguir hablando con una instancia vieja. Ejecuta:

```bash
pnpm --filter web smoke:signing
```

Ese smoke reproduce el flujo de UI: firma inmediata de ADMIN, certificado pendiente creado por STAFF y firma posterior por ADMIN.

## Certificado heredado sin payload

Si un certificado `SIGNED` no tiene `canonicalPayload`, fue creado antes de la evidencia criptografica persistida o la base local esta desactualizada. En desarrollo, regenera datos:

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

La llave demo vive en `services/signing/data/gnupg` al ejecutar el servicio localmente desde `services/signing`, o en el volumen Docker `signing-data`. Si borras ese directorio o volumen, el servicio generara otra llave y las firmas antiguas dejaran de verificarse con esa instancia.

La passphrase demo default esperada por el servicio es:

```txt
pasitos-dev-gpg-passphrase-change-me
```

Si GPG devuelve `GPG detached signing failed` al firmar, revisa que el servicio este usando la misma passphrase con la que se genero el keyring. El servicio usa `--pinentry-mode loopback` para firma no interactiva.

Si cambias passphrase, fingerprint, `GNUPGHOME` o regeneras la llave demo, resetea la base local:

```bash
pnpm --filter web exec prisma db push --force-reset
pnpm --filter web db:seed
```

Luego verifica:

```bash
pnpm --filter web smoke:signing
```

## Documentos retirados

La ruta `/dashboard/documents` y el modelo `Document` fueron eliminados. Si una base local vieja tiene tabla `documents`, el primer `db:push` puede pedir aceptar perdida de datos. En desarrollo local puedes ejecutar:

```bash
pnpm --filter web exec prisma db push --accept-data-loss
```

Despues de eso el comando normal `pnpm --filter web db:push` debe pasar.

## Duplicados de certificados

Si al crear un certificado aparece el aviso de duplicado, busca un certificado `SIGNED` vigente o `PENDING_SIGNATURE` con la misma CURP y curso. Para corregir datos, primero revoca o rechaza el certificado anterior. Certificados vencidos, revocados, rechazados o eliminados no bloquean una nueva emision.
