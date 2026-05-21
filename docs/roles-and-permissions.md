# Roles y permisos

## Roles

**ADMIN**  
Administrador principal. Puede operar todos los modulos, ver auditoria, administrar permisos futuros y realizar firma criptografica institucional.

**STAFF**  
Personal operativo. Puede emitir certificados, crear documentos, subir expedientes y recuperar contenido cifrado, pero no puede firmar documentos ni ver auditoria.

**LECTOR**  
Usuario interno de solo consulta. Puede entrar al dashboard, ver certificados, documentos, metadatos de expedientes y analitica agregada. No muta datos ni accede a contenido desencriptado.

**PUBLICO**  
Usuario sin sesion. Solo puede verificar certificados por ID y descargar el PDF desde el flujo publico cuando el certificado existe.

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
| Descargar PDF de certificado | Si | Si | Si | Si |
| Crear documentos | Si | Si | No | No |
| Ver documentos | Si | Si | Si | No |
| Firmar documentos | Si | No | No | No |
| Firma institucional de certificados | Si | No | No | No |
| Ver metadatos de expedientes | Si | Si | Si | No |
| Subir expedientes | Si | Si | No | No |
| Previsualizar expediente desencriptado | Si | Si | No | No |
| Descargar expediente desencriptado | Si | Si | No | No |
| Ver auditoria | Si | No | No | No |
| Administrar usuarios/roles | Si | No | No | No |

## Fuente tecnica

La matriz vive en `apps/web/src/lib/rbac.ts`. El middleware, la navegacion y las acciones server-side usan esa misma fuente:

- `apps/web/src/middleware.ts`
- `apps/web/src/components/layout/dashboard-shell.tsx`
- `apps/web/src/lib/auth.ts`
- acciones en `apps/web/src/app/actions/`
