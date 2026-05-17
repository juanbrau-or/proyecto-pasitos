# Producto Pasitos

Pasitos digitaliza procesos administrativos sensibles de una organizacion social: emision de certificados verificables, firma de documentos institucionales, resguardo de expedientes y auditoria operativa.

## Roles del Sistema

| Rol | Descripcion |
| --- | --- |
| ADMIN | Administracion general. Puede emitir certificados, acceder a expedientes, revisar analitica y auditar operaciones. |
| STAFF | Personal administrativo. Puede emitir certificados y gestionar expedientes, pero no acceder a analitica ejecutiva ni firmar documentos. |
| DIRECTOR | Representante directivo/legal. Puede firmar documentos, revisar expedientes y consultar analitica. |
| PUBLICO | Tercero externo que escanea un QR o visita una URL de verificacion. No requiere login. |

## Matriz de Control de Acceso

| Modulo / Ruta | ADMIN | STAFF | DIRECTOR | PUBLICO |
| --- | --- | --- | --- | --- |
| `/dashboard` | ✓ | ✓ | ✓ |  |
| `/dashboard/analytics` | ✓ |  | ✓ |  |
| `/dashboard/certificates` | ✓ | ✓ |  |  |
| `/dashboard/signatures` |  |  | ✓ |  |
| `/dashboard/files` | ✓ | ✓ | ✓ |  |
| `/api/certificates/[id]/pdf` | ✓ | ✓ | ✓ |  |
| `/verify/*` | ✓ | ✓ | ✓ | ✓ |
| `/login` | ✓ | ✓ | ✓ | ✓ |

Regla general: el middleware bloquea rutas de dashboard sin sesion. Las Server Actions vuelven a validar rol en servidor antes de mutar datos.

## Modulos de Producto

### Certificacion Digital

Objetivo: emitir constancias oficiales verificables por terceros.

Datos principales:

- Alumno.
- Curso.
- Fecha de emision.
- Identificador UUID.
- URL publica de validacion.
- PDF oficial en bucket privado.

Reglas:

- Solo `ADMIN` y `STAFF` pueden emitir certificados.
- Cada certificado genera un UUID unico.
- El QR apunta a `/verify/[id]`.
- La pagina publica solo muestra datos necesarios para validar autenticidad.
- El PDF se descarga mediante URL firmada temporal.
- La emision crea un evento `CREATE_CERTIFICATE` en auditoria.

### Firma Electronica

Objetivo: permitir que Direccion firme documentos institucionales y deje evidencia criptografica.

Estados:

```text
PENDING -> SIGNED
```

Reglas:

- Solo `DIRECTOR` puede firmar.
- Un documento `SIGNED` no puede re-firmarse.
- La firma genera un hash SHA-256.
- La firma guarda `signedAt`, `signedByDirectorId` y `signatureHash`.
- La firma crea un evento `SIGN_DOCUMENT` en auditoria.

### Expedientes Seguros

Objetivo: resguardar informacion sensible de beneficiarios.

Reglas:

- Acceso permitido a roles internos autenticados.
- Los archivos se cifran con `aes-256-gcm` antes o durante el flujo de almacenamiento.
- El bucket S3/MinIO es privado.
- Las descargas usan URLs firmadas temporales.
- Cada lectura o escritura genera un log de auditoria.

### Analitica

Objetivo: dar visibilidad ejecutiva sobre operacion, cumplimiento y seguridad.

Reglas:

- Acceso solo para `ADMIN` y `DIRECTOR`.
- Las agregaciones se calculan en PostgreSQL.
- Si no hay datos suficientes, la UI muestra ceros o estados vacios sin romperse.

## Flujo Critico: Certificado

1. `ADMIN` o `STAFF` entra a `/dashboard/certificates`.
2. Llena alumno y curso.
3. El servidor valida sesion y rol.
4. El sistema genera UUIDv4.
5. El sistema calcula `qrCodeUrl`.
6. Se genera el QR.
7. Se crea PDF institucional con alumno, curso, fecha, ID y QR.
8. El PDF se sube al bucket privado.
9. Se guarda el registro `Certificate` en PostgreSQL.
10. Se registra `AuditLog` con `CREATE_CERTIFICATE`.
11. Un tercero escanea el QR.
12. El tercero visita `/verify/[id]`.
13. Si el certificado existe, ve "Certificado Verificado Exitosamente".
14. Si el certificado no existe, ve "Certificado No Valido o Falsificado".

## Flujo Critico: Firma de Documento

1. Un documento institucional inicia con estado `PENDING`.
2. `DIRECTOR` entra a `/dashboard/signatures`.
3. Revisa el contenido del documento.
4. Presiona "Firmar documento".
5. El servidor valida que el rol sea exactamente `DIRECTOR`.
6. El servidor valida que el documento exista y siga en estado `PENDING`.
7. Se genera hash SHA-256 con:

```text
documentId + content + directorId + timestamp + ENCRYPTION_KEY
```

8. En una transaccion Prisma:
   - el documento pasa a `SIGNED`;
   - se guarda `signatureHash`;
   - se guarda `signedAt`;
   - se guarda `signedByDirectorId`;
   - se crea `AuditLog` con `SIGN_DOCUMENT`.
9. La UI muestra el documento en historial y permite copiar el hash completo.

## Reglas de Auditoria

La auditoria debe registrar operaciones sensibles:

- `CREATE_CERTIFICATE`
- `SIGN_DOCUMENT`
- `READ`
- `WRITE`
- `DELETE`

Cada log incluye:

- timestamp;
- userId;
- userRole;
- action;
- resourceId;
- status (`SUCCESS` o `DENIED`).

## Principios de UX

- Las rutas protegidas redirigen en lugar de mostrar errores tecnicos.
- Las pantallas con datos asincronos tienen skeletons.
- Los estados vacios son explicitos.
- Las acciones sensibles muestran loading y errores de forma local.
- La validacion publica debe ser clara para usuarios externos sin contexto tecnico.
