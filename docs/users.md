# Usuarios

## Desde la interfaz

Un usuario con rol `ADMIN` puede entrar a:

```txt
/dashboard/users
```

Desde ahí puede ver usuarios existentes, crear usuarios nuevos, asignar rol `ADMIN`, `STAFF` o `LECTOR`, actualizar roles, y activar o desactivar cuentas.

El cambio de rol requiere confirmación, se valida del lado servidor y se audita con `UPDATE_USER_ROLE`. No se permite dejar el sistema sin administradores activos.

## Desde Prisma Studio

```bash
pnpm --filter web db:studio
```

Abre el modelo `User`. Los campos útiles para soporte local son:

- `id`
- `name`
- `email`
- `role`
- `active`
- `createdAt`
- `updatedAt`

## Desde SQLite local

La base demo usa SQLite en `apps/web/prisma/dev.db`. Si tienes `sqlite3` instalado:

```bash
sqlite3 apps/web/prisma/dev.db \
  'SELECT id, name, email, role, active, createdAt FROM users ORDER BY createdAt DESC;'
```

## Si se migra a PostgreSQL

Este repo no usa PostgreSQL en la configuración demo actual. Si en un entorno futuro se usa Docker con PostgreSQL, el equivalente sería entrar al contenedor y consultar la tabla `users`, por ejemplo:

```bash
docker exec -it pasitos-postgres psql -U pasitos -d pasitos
```

```sql
SELECT id, name, email, role, active, "createdAt"
FROM users
ORDER BY "createdAt" DESC;
```

Ajusta usuario, base y nombre de contenedor al entorno real.

## Seguridad

Las contraseñas no se pueden ver en texto plano. La base solo almacena `passwordHash` con `scrypt`. Para recuperar acceso, crea un usuario nuevo o implementa un reset de contraseña; no intentes leer contraseñas desde la base.

Los usuarios demo y sus contraseñas documentadas son solo para desarrollo local/demo.
