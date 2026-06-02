import { Power, UserPlus } from "lucide-react";
import { createUserAction, setUserActiveAction, updateUserRoleAction } from "@/app/actions/users";
import { StatusPill } from "@/components/ui/status-pill";
import { requirePagePermission } from "@/lib/auth";
import { prisma } from "@/lib/db/prisma";
import { formatDateTime } from "@/lib/format";
import { isRole, roleLabels, type Role } from "@/lib/rbac";

const errorMessages: Record<string, string> = {
  "missing-fields": "Completa todos los campos obligatorios.",
  "invalid-email": "El correo no tiene un formato válido.",
  "invalid-role": "Selecciona un rol interno válido.",
  "password-short": "La contraseña temporal debe tener al menos 8 caracteres.",
  "password-mismatch": "La confirmación de contraseña no coincide.",
  "duplicate-email": "Ya existe un usuario con ese correo.",
  "not-found": "El usuario seleccionado no existe.",
  "self-disable": "No puedes desactivar tu propio usuario.",
  "last-admin": "Debe quedar al menos un administrador activo.",
  "role-confirmation": "Confirma el cambio de rol antes de guardarlo.",
};

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<{ created?: string; updated?: string; error?: string }>;
}) {
  await requirePagePermission("MANAGE_USERS");
  const params = await searchParams;
  const users = await prisma.user.findMany({
    orderBy: [{ active: "desc" }, { createdAt: "desc" }],
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      active: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  const roleCounts = users.reduce<Record<Role, number>>(
    (counts, user) => {
      if (isRole(user.role) && user.role !== "PUBLICO") counts[user.role] += 1;
      return counts;
    },
    { ADMIN: 0, STAFF: 0, LECTOR: 0, PUBLICO: 0 },
  );

  return (
    <>
      <header className="page-header">
        <div>
          <p className="eyebrow">Administración</p>
          <h1 className="page-title">Usuarios</h1>
          <p className="page-description">Administra cuentas internas, roles y accesos.</p>
        </div>
      </header>

      {params.created ? <div className="notice">Usuario creado correctamente: <span className="hash">{params.created}</span></div> : null}
      {params.updated ? <div className="notice">Estado de usuario actualizado: <span className="hash">{params.updated}</span></div> : null}
      {params.error ? (
        <div className="notice" style={{ borderColor: "#fecdd3", background: "#fff1f2", color: "#be123c" }}>
          {errorMessages[params.error] ?? "No se pudo completar la operación."}
        </div>
      ) : null}

      <section className="grid grid-3" style={{ marginBottom: 18 }}>
        <div className="card metric-card">
          <p className="metric-label">Administradores</p>
          <p className="metric-value">{roleCounts.ADMIN}</p>
        </div>
        <div className="card metric-card">
          <p className="metric-label">Staff</p>
          <p className="metric-value">{roleCounts.STAFF}</p>
        </div>
        <div className="card metric-card">
          <p className="metric-label">Lectores</p>
          <p className="metric-value">{roleCounts.LECTOR}</p>
        </div>
      </section>

      <section className="grid grid-2" style={{ marginBottom: 18 }}>
        <div className="card">
          <h2 className="section-title">Crear usuario</h2>
          <form action={createUserAction} className="form-grid">
            <div className="field">
              <label htmlFor="name">Nombre</label>
              <input id="name" name="name" required autoComplete="name" />
            </div>
            <div className="field">
              <label htmlFor="email">Correo</label>
              <input id="email" name="email" type="email" required autoComplete="email" />
            </div>
            <div className="field">
              <label htmlFor="role">Rol</label>
              <select id="role" name="role" required defaultValue="STAFF">
                <option value="ADMIN">{roleLabels.ADMIN}</option>
                <option value="STAFF">{roleLabels.STAFF}</option>
                <option value="LECTOR">{roleLabels.LECTOR}</option>
              </select>
            </div>
            <div className="grid grid-2">
              <div className="field">
                <label htmlFor="password">Contraseña temporal</label>
                <input id="password" name="password" type="password" minLength={8} required autoComplete="new-password" />
              </div>
              <div className="field">
                <label htmlFor="confirmPassword">Confirmar contraseña</label>
                <input id="confirmPassword" name="confirmPassword" type="password" minLength={8} required autoComplete="new-password" />
              </div>
            </div>
            <label className="button-row" style={{ justifyContent: "flex-start" }}>
              <input type="checkbox" name="active" defaultChecked /> Activo
            </label>
            <button className="button" type="submit"><UserPlus size={17} /> Crear usuario</button>
          </form>
        </div>

        <div className="card">
          <h2 className="section-title">Reglas aplicadas</h2>
          <div className="grid">
            <p>El correo se normaliza en minúsculas y no se permiten duplicados.</p>
            <p>La contraseña temporal se guarda con hash.</p>
            <p>Los cambios de rol y estado quedan registrados en auditoría.</p>
          </div>
        </div>
      </section>

      <section className="card">
        <h2 className="section-title">Usuarios registrados</h2>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Usuario</th>
                <th>Rol</th>
                <th>Estado</th>
                <th>Creación</th>
                <th>Actualización</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id}>
                  <td>
                    <strong>{user.name}</strong>
                    <br />
                    {user.email}
                    <br />
                    <span className="hash">{user.id}</span>
                  </td>
                  <td>
                    <form action={updateUserRoleAction} className="form-grid role-update-form">
                      <input type="hidden" name="userId" value={user.id} />
                      <div className="field">
                        <label htmlFor={`role-${user.id}`}>Rol</label>
                        <select id={`role-${user.id}`} name="role" defaultValue={user.role}>
                          <option value="ADMIN">{roleLabels.ADMIN}</option>
                          <option value="STAFF">{roleLabels.STAFF}</option>
                          <option value="LECTOR">{roleLabels.LECTOR}</option>
                        </select>
                      </div>
                      <label className="button-row" style={{ justifyContent: "flex-start" }}>
                        <input type="checkbox" name="confirmRoleChange" required /> Confirmo el cambio
                      </label>
                      <button className="outline-button" type="submit">Actualizar rol</button>
                    </form>
                  </td>
                  <td><StatusPill value={user.active ? "ACTIVE" : "INACTIVE"}>{user.active ? "Activo" : "Inactivo"}</StatusPill></td>
                  <td>{formatDateTime(user.createdAt)}</td>
                  <td>{formatDateTime(user.updatedAt)}</td>
                  <td>
                    <form action={setUserActiveAction}>
                      <input type="hidden" name="userId" value={user.id} />
                      <input type="hidden" name="active" value={user.active ? "false" : "true"} />
                      <button className={user.active ? "danger-button" : "button"} type="submit">
                        <Power size={15} /> {user.active ? "Desactivar" : "Activar"}
                      </button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
