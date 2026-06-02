# Seguridad

## Autenticacion

La autenticacion usa cookie HTTP-only con payload firmado por HMAC-SHA256. El servidor consulta la base para confirmar que el usuario siga activo.

Variable critica:

```env
AUTH_SECRET="secreto-largo"
```

## Control de acceso

RBAC se valida en tres capas:

- proxy/middleware para dashboard y APIs sensibles;
- UI para ocultar acciones no permitidas;
- server actions y rutas API para validar antes de mutar, firmar o desencriptar.

## Firma criptografica

Los certificados no usan solo hash interno. La app crea un payload canonico y solicita una firma GPG detached al servicio Python con `python-gnupg`.

El servicio firma los bytes UTF-8 exactos recibidos. Para GnuPG no interactivo usa `--pinentry-mode loopback` y passphrase demo `pasitos-dev-gpg-passphrase-change-me` salvo que variables de entorno indiquen otra.

## Payload canonico de certificados

`buildCertificateCanonicalPayload` genera payload version `certificate-v2` con:

- ID;
- nombre(s), apellidos y nombre completo;
- fecha de nacimiento;
- CURP;
- correo;
- curso;
- fechas de inicio y termino;
- calificacion;
- resultado;
- fecha de emision y vencimiento administrativo;
- creador;
- firmante;
- `signedAt`.

Este payload puede contener datos personales sensibles o de cuidado especial, por lo que:

- se persiste internamente para verificar la firma;
- se firma completo para proteger integridad;
- no se expone en `/verify/[id]`;
- no aparece en el PDF.

La pagina publica solo muestra hash del payload, algoritmo, fingerprint, firmante, fecha de firma y estado criptografico.

## Regla anti-duplicados

El servidor impide certificados duplicados vigentes o pendientes por persona y curso. Usa CURP + curso y respaldo por nombre(s), apellidos, fecha de nacimiento + curso. No bloquean certificados vencidos, rechazados, revocados o eliminados.

## Datos sensibles

CURP, fecha de nacimiento, correo y expedientes no se muestran publicamente. LECTOR no ve CURP/correo/nacimiento completos en listados internos. ADMIN y STAFF pueden verlos para operacion autorizada.

## Verificacion publica

`/verify/[id]` distingue:

- valido y vigente;
- firmado pero vencido;
- pendiente;
- rechazado;
- revocado;
- firma invalida;
- firma no verificable por servicio GPG no disponible;
- evidencia heredada o incompleta.

Si el servicio GPG no responde, la UI reporta "firma no verificable", no "firma invalida".

## Expedientes cifrados

Los archivos se cifran antes de almacenarse con AES-256-GCM:

- IV aleatorio de 12 bytes;
- auth tag persistido;
- llave derivada con `scrypt` desde `ENCRYPTION_KEY`;
- almacenamiento privado.

ADMIN y STAFF pueden preview/descarga desencriptada. LECTOR solo ve metadatos. Preview/descarga validan permiso y auditan la operacion.

Las carpetas de expedientes usan soft delete. Solo ADMIN puede renombrar, mover o eliminar carpetas, y solo se eliminan carpetas vacias. STAFF puede crear carpetas y mover archivos.

## Auditoria

Se auditan operaciones sensibles:

- login exitoso o denegado;
- emision y firma de certificados;
- rechazo, revocacion y eliminacion de certificados;
- visualizacion inline y descarga de PDF;
- creacion, renombrado, movimiento y eliminacion de carpetas;
- subida, movimiento, preview, descarga y eliminacion de expedientes;
- accesos denegados;
- lectura de analitica y auditoria;
- administracion de usuarios.

La auditoria solo es visible para ADMIN y el detalle completo inicia colapsado para evitar exposicion accidental.

## Privacidad

La ruta publica `/aviso-de-privacidad` contiene una plantilla funcional alineada al marco mexicano de proteccion de datos personales en posesion de particulares. No sustituye asesoria legal y debe revisarse antes de produccion.
