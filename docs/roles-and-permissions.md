# Roles y permisos

## Roles

**ADMIN**  
Acceso completo. Emite, firma, rechaza, revoca, elimina segun reglas, administra usuarios, gestiona carpetas y consulta auditoria.

**STAFF**  
Operacion diaria. Puede crear certificados pendientes, subir expedientes, crear carpetas, mover archivos y recuperar contenido cifrado, pero no firma certificados ni ve auditoria.

**LECTOR**  
Consulta interna. Puede ver certificados, analitica agregada y metadatos de expedientes. No muta datos ni accede a contenido desencriptado.

**PUBLICO**  
Usuario sin sesion. Solo verifica certificados y consulta PDF publico cuando el certificado esta firmado y disponible.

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
| Ver metadatos de expedientes | Si | Si | Si | No |
| Navegar carpetas de expedientes | Si | Si | Si | No |
| Crear carpetas de expedientes | Si | Si | No | No |
| Renombrar carpetas | Si | No | No | No |
| Mover carpetas | Si | No | No | No |
| Eliminar carpetas vacias | Si | No | No | No |
| Subir expedientes | Si | Si | No | No |
| Mover expediente entre carpetas | Si | Si | No | No |
| Previsualizar expediente desencriptado | Si | Si | No | No |
| Descargar expediente desencriptado | Si | Si | No | No |
| Eliminar expedientes cifrados | Si | Solo propios | No | No |
| Ver auditoria | Si | No | No | No |
| Ver usuarios | Si | No | No | No |
| Crear usuarios | Si | No | No | No |
| Desactivar usuarios | Si | No | No | No |

La seccion de documentos/firma institucional separada fue removida y ya no aparece en navegacion ni permisos.

## Fuente tecnica

La matriz vive en `apps/web/src/lib/rbac.ts`. El middleware, la navegacion y las acciones server-side usan esa misma fuente:

- `apps/web/src/proxy.ts`
- `apps/web/src/components/layout/dashboard-nav.tsx`
- `apps/web/src/lib/auth.ts`
- acciones en `apps/web/src/app/actions/`
