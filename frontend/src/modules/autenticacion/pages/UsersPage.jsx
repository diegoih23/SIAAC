import { useState } from "react";
import { RefreshCw, ShieldCheck, UserCheck, UserX } from "lucide-react";
import Card from "../../../components/ui/Card";
import EmptyState from "../../../components/ui/EmptyState";
import { useApi } from "../../../hooks/useApi";
import { endpoints } from "../../../api/endpoints";
import authService from "../services/authService";
import { useAuthStore } from "../../../store/authStore";
import { useFeedback } from "../../../components/ui/Feedback";
import { requestMessage } from "../../../utils/requestMessage";

export default function UsersPage() {
  const { items, loading, reload } = useApi(endpoints.auth.users);
  const [saving, setSaving] = useState(null);
  const currentId = useAuthStore((state) => state.user?.id);
  const { confirm, notify } = useFeedback();

  const updateRole = async (user, role) => {
    setSaving(user.id);
    try {
      await authService.updateUser(user.id, { role });
      notify(`Rol de @${user.username} actualizado.`);
      await reload();
    } catch (requestError) {
      notify(requestMessage(requestError, "No se pudo actualizar el rol."), "error");
    } finally {
      setSaving(null);
    }
  };

  const toggleActive = async (user) => {
    if (user.is_active && !await confirm(`¿Desactivar a @${user.username}? No podrá iniciar sesión hasta que se reactive su cuenta.`)) return;
    setSaving(user.id);
    try {
      await authService.updateUser(user.id, { is_active: !user.is_active });
      notify(`Cuenta de @${user.username} ${user.is_active ? "desactivada" : "activada"}.`);
      await reload();
    } catch (requestError) {
      notify(requestMessage(requestError, "No se pudo actualizar el usuario."), "error");
    } finally {
      setSaving(null);
    }
  };

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>Usuarios y roles</h1>
          <p>Administra el acceso de operadores y administradores de SIAAC.</p>
        </div>
        <button className="btn btn-ghost" onClick={reload}><RefreshCw size={16} /> Actualizar</button>
      </header>

      <Card title="Usuarios" subtitle={loading ? "Cargando…" : `${items.length} usuarios`}>
        {items.length === 0 && !loading ? (
          <EmptyState title="Sin usuarios" description="No existen usuarios para administrar." />
        ) : (
          <div className="user-management-list">
            {items.map((user) => (
              <article className="user-management-row" key={user.id}>
                <div className="user-management-avatar"><ShieldCheck size={18} /></div>
                <div className="user-management-info">
                  <strong>{user.full_name || user.username}{user.id === currentId && " · Tu cuenta"}</strong>
                  <span>{user.email} · @{user.username}</span>
                </div>
                <select
                  value={user.role}
                  disabled={saving !== null || user.id === currentId}
                  onChange={(event) => updateRole(user, event.target.value)}
                  aria-label={`Rol de ${user.username}`}
                >
                  <option value="ADMIN">Administrador</option>
                  <option value="OPERATOR">Operador</option>
                  <option value="VIEWER">Consulta</option>
                </select>
                <span className={`status-badge tone-${user.is_active ? "success" : "muted"}`}>
                  {user.is_active ? "Activo" : "Inactivo"}
                </span>
                <button
                  className="btn btn-ghost"
                  type="button"
                  disabled={saving !== null || user.id === currentId}
                  onClick={() => toggleActive(user)}
                  aria-label={`${user.is_active ? "Desactivar" : "Activar"} a ${user.username}`}
                  title={user.id === currentId ? "Tu cuenta no se puede desactivar desde aquí" : undefined}
                >
                  {user.is_active ? <UserX size={16} /> : <UserCheck size={16} />}
                  {user.is_active ? "Desactivar" : "Activar"}
                </button>
              </article>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
