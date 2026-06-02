# Roles y permisos

## Roles

**ADMIN**  
Acceso completo. Emite, firma, rechaza, revoca y elimina según reglas; administra usuarios, actualiza roles, gestiona carpetas y consulta auditoría.

**STAFF**  
Operación diaria. Puede crear certificados pendientes, subir expedientes, crear carpetas, mover archivos y recuperar contenido cifrado, pero no firma certificados ni ve auditoría.

**LECTOR**  
Consulta interna. Puede ver certificados, analítica agregada y metadatos de expedientes. No muta datos ni accede a contenido desencriptado.

**PÚBLICO**  
Usuario sin sesión. Solo verifica certificados y consulta PDF público cuando el certificado está firmado y disponible.

## Matriz implementada

| Acción | ADMIN | STAFF | LECTOR | PÚBLICO |
|---|---:|---:|---:|---:|
| Iniciar sesión | Sí | Sí | Sí | No |
| Entrar al dashboard | Sí | Sí | Sí | No |
| Ver resumen | Sí | Sí | Sí | No |
| Ver analítica agregada | Sí | Sí | Sí | No |
| Ver certificados | Sí | Sí | Sí | No |
| Buscar y paginar certificados | Sí | Sí | Sí | No |
| Buscar certificados por CURP/correo | Sí | Sí | No | No |
| Emitir certificado individual | Sí | Sí | No | No |
| Emitir certificados en lote | Sí | Sí | No | No |
| Verificar certificado por ID | Sí | Sí | Sí | Sí |
| Ver PDF de certificado firmado | Sí | Sí | Sí | Sí |
| Descargar PDF de certificado firmado desde plataforma interna | Sí | Sí | Sí | No |
| Firmar certificado individual | Sí | No | No | No |
| Firmar certificados en lote | Sí | No | No | No |
| Rechazar certificados pendientes | Sí | No | No | No |
| Revocar certificados | Sí | No | No | No |
| Eliminar certificados pendientes, rechazados o revocados | Sí | No | No | No |
| Ver metadatos de expedientes | Sí | Sí | Sí | No |
| Navegar carpetas de expedientes | Sí | Sí | Sí | No |
| Crear carpetas de expedientes | Sí | Sí | No | No |
| Renombrar carpetas | Sí | No | No | No |
| Mover carpetas | Sí | No | No | No |
| Eliminar carpetas vacías | Sí | No | No | No |
| Subir expedientes | Sí | Sí | No | No |
| Mover expediente entre carpetas | Sí | Sí | No | No |
| Previsualizar expediente desencriptado | Sí | Sí | No | No |
| Descargar expediente desencriptado | Sí | Sí | No | No |
| Eliminar expedientes cifrados | Sí | Solo propios | No | No |
| Ver auditoría | Sí | No | No | No |
| Ver usuarios | Sí | No | No | No |
| Crear usuarios | Sí | No | No | No |
| Actualizar roles de usuario | Sí | No | No | No |
| Desactivar usuarios | Sí | No | No | No |

No se puede dejar el sistema sin administradores activos. Los cambios de rol se confirman en UI, se validan en server action y se auditan con `UPDATE_USER_ROLE`.

La sección de documentos/firma institucional separada fue removida y ya no aparece en navegación ni permisos.

## Fuente técnica

La matriz vive en `apps/web/src/lib/rbac.ts`. El middleware, la navegación y las acciones server-side usan esa misma fuente:

- `apps/web/src/proxy.ts`
- `apps/web/src/components/layout/dashboard-nav.tsx`
- `apps/web/src/lib/auth.ts`
- acciones en `apps/web/src/app/actions/`
