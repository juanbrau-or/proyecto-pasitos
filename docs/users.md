# Usuarios

## Desde la interfaz

Un usuario con rol `ADMIN` puede entrar a:

```txt
/dashboard/users
```

Desde ahi puede ver usuarios existentes, crear usuarios nuevos, asignar rol `ADMIN`, `STAFF` o `LECTOR`, y activar o desactivar cuentas.

## Desde Prisma Studio

```bash
pnpm --filter web db:studio
```

Abre el modelo `User`. Los campos utiles para soporte local son:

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

Este repo no usa PostgreSQL en la configuracion demo actual. Si en un entorno futuro se usa Docker con PostgreSQL, el equivalente seria entrar al contenedor y consultar la tabla `users`, por ejemplo:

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

Las passwords no se pueden ver en texto plano. La base solo almacena `passwordHash` con `scrypt`. Para recuperar acceso, crea un usuario nuevo o implementa un reset de password; no intentes leer passwords desde la base.

Los usuarios demo y sus passwords documentadas son solo para desarrollo local/demo.
