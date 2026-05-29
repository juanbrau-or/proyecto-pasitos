# Roles y permisos

## Roles

**ADMIN**  
Administrador principal. Puede operar todos los modulos, ver auditoria, administrar permisos futuros y realizar firma criptografica institucional.

**STAFF**  
Personal operativo. Puede crear certificados, crear documentos, subir expedientes, organizar carpetas y recuperar contenido cifrado, pero no puede firmar certificados/documentos ni ver auditoria.

**LECTOR**  
Usuario interno de solo consulta. Puede entrar al dashboard, ver certificados, documentos, metadatos de expedientes y analitica agregada. No muta datos ni accede a contenido desencriptado.

**PUBLICO**  
Usuario sin sesion. Solo puede verificar certificados por ID y descargar el PDF desde el flujo publico cuando el certificado esta firmado y disponible.

## Matriz implementada

| Accion | ADMIN | STAFF | LECTOR | PUBLICO |
|---|---:|---:|---:|---:|
| Iniciar sesion | Si | Si | Si | No |
| Entrar al dashboard | Si | Si | Si | No |
| Ver resumen | Si | Si | Si | No |
| Ver analitica agregada | Si | Si | Si | No |
| Ver certificados | Si | Si | Si | No |
| Emitir certificado individual | Si | Si | No | No |
| Emitir certificados en lote | Si | Si | No | No |
| Verificar certificado por ID | Si | Si | Si | Si |
| Descargar PDF de certificado firmado | Si | Si | Si | Si |
| Firmar certificado individual | Si | No | No | No |
| Firmar certificados en lote | Si | No | No | No |
| Rechazar certificados pendientes | Si | No | No | No |
| Revocar certificados | Si | No | No | No |
| Eliminar certificados pendientes, rechazados o revocados | Si | No | No | No |
| Crear documentos | Si | Si | No | No |
| Ver documentos | Si | Si | Si | No |
| Firmar documentos | Si | No | No | No |
| Ver metadatos de expedientes | Si | Si | Si | No |
| Crear carpetas de expedientes | Si | Si | No | No |
| Subir expedientes | Si | Si | No | No |
| Mover expediente entre carpetas | Si | Si | No | No |
| Previsualizar expediente desencriptado | Si | Si | No | No |
| Descargar expediente desencriptado | Si | Si | No | No |
| Eliminar expedientes cifrados | Si | Solo propios | No | No |
| Ver auditoria | Si | No | No | No |
| Ver usuarios | Si | No | No | No |
| Crear usuarios | Si | No | No | No |
| Desactivar usuarios | Si | No | No | No |
| Administrar usuarios/roles | Si | No | No | No |

## Usuarios

La administracion de usuarios esta disponible en `/dashboard/users` y solo aparece en navegacion para `ADMIN`.

Las acciones server-side vuelven a validar `MANAGE_USERS` aunque la UI o el middleware ya oculten la seccion. Al crear usuarios se normaliza el correo a lowercase, se rechazan correos duplicados, se valida password temporal minima de 8 caracteres y se guarda un hash, no la password en texto plano.

## Fuente tecnica

La matriz vive en `apps/web/src/lib/rbac.ts`. El middleware, la navegacion y las acciones server-side usan esa misma fuente:

- `apps/web/src/proxy.ts`
- `apps/web/src/components/layout/dashboard-shell.tsx`
- `apps/web/src/lib/auth.ts`
- acciones en `apps/web/src/app/actions/`
