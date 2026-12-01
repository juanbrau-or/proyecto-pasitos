# Seguridad

## Autenticación

La autenticación usa cookie HTTP-only con payload firmado por HMAC-SHA256. El servidor consulta la base para confirmar que el usuario siga activo.

Variable crítica:

```env
AUTH_SECRET="secreto-largo"
```

## Control de acceso

RBAC se valida en tres capas:

- proxy/middleware para dashboard y APIs sensibles;
- UI para ocultar acciones no permitidas;
- server actions y rutas API para validar antes de mutar, firmar o desencriptar.

## Firma criptográfica

Los certificados no usan solo hash interno. La app crea un payload canónico y solicita una firma GPG detached al servicio Python con `python-gnupg`.

El servicio firma los bytes UTF-8 exactos recibidos. Para GnuPG no interactivo usa `--pinentry-mode loopback` y passphrase demo `pasitos-dev-gpg-passphrase-change-me` salvo que variables de entorno indiquen otra.

## Payload canónico de certificados

`buildCertificateCanonicalPayload` genera payload versión `certificate-v2` con:

- folio alfanumérico de 16 caracteres;
- nombre(s), apellidos y nombre completo;
- fecha de nacimiento;
- CURP;
- correo;
- curso;
- fechas de inicio y término;
- calificación;
- resultado;
- fecha de emisión y vencimiento administrativo;
- creador;
- firmante;
- `signedAt`.

Este payload puede contener datos personales sensibles o de cuidado especial, por lo que:

- se persiste internamente para verificar la firma;
- se firma completo para proteger integridad;
- no se expone en `/verify/[id]`;
- no aparece en el PDF.

La página pública solo muestra hash del payload, algoritmo, fingerprint, firmante, fecha de firma y estado criptográfico.

## Regla anti-duplicados

El servidor impide certificados duplicados vigentes o pendientes por persona y curso. Usa CURP + curso y respaldo por nombre(s), apellidos, fecha de nacimiento + curso. No bloquean certificados vencidos, rechazados, revocados o eliminados.

## Datos sensibles

CURP, fecha de nacimiento, correo y expedientes no se muestran públicamente. LECTOR no ve CURP/correo/nacimiento completos en listados internos. ADMIN y STAFF pueden verlos para operación autorizada y pueden buscarlos internamente.

## Verificación pública

`/verify/[id]` distingue:

- válido y vigente;
- firmado pero vencido;
- pendiente;
- rechazado;
- revocado;
- firma inválida;
- firma no verificable por servicio GPG no disponible;
- evidencia criptográfica incompleta.

Si el servicio GPG no responde, la UI reporta "firma no verificable", no "firma inválida". La vista pública solo muestra **Ver PDF** cuando corresponde; no muestra un botón separado de descarga.

## Expedientes cifrados

Los archivos se cifran antes de almacenarse con AES-256-GCM:

- IV aleatorio de 12 bytes;
- auth tag persistido;
- llave derivada con `scrypt` desde `ENCRYPTION_KEY`;
- almacenamiento privado.

ADMIN y STAFF pueden preview/descarga desencriptada. LECTOR solo ve metadatos. Preview/descarga validan permiso y auditan la operación.

Las carpetas de expedientes usan soft delete. Solo ADMIN puede renombrar, mover o eliminar carpetas, y solo se eliminan carpetas vacías. STAFF puede crear carpetas y mover archivos.

## Auditoría

Se auditan operaciones sensibles:

- login exitoso o denegado;
- emisión y firma de certificados;
- rechazo, revocación y eliminación de certificados;
- visualización inline y descarga de PDF;
- creación, renombrado, movimiento y eliminación de carpetas;
- subida, movimiento, preview, descarga y eliminación de expedientes;
- accesos denegados;
- lectura de analítica y auditoría;
- creación, activación, desactivación y cambio de rol de usuarios.

La auditoría solo es visible para ADMIN y el detalle completo inicia colapsado para evitar exposición accidental.

## Privacidad

La ruta pública `/aviso-de-privacidad` contiene una plantilla funcional alineada al marco mexicano de protección de datos personales en posesión de particulares. No sustituye asesoría legal y debe revisarse antes de producción.
