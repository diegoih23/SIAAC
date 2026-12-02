import { useState } from "react";
import { Edit2, Leaf, Plus, RefreshCw, Trash2, X } from "lucide-react";
import { useAuthStore } from "../../../store/authStore";
import Card from "../../../components/ui/Card";
import EmptyState from "../../../components/ui/EmptyState";
import { useFeedback } from "../../../components/ui/Feedback";
import { requestMessage } from "../../../utils/requestMessage";
import { useApi } from "../../../hooks/useApi";
import { endpoints } from "../../../api/endpoints";
import cropsService from "../services/cropsService";

const EMPTY = {
  name: "", variety: "", scientific_name: "", description: "",
  planting_date: "", harvest_date: "", status: "GROWING", assigned_users: [],
};

export default function CropsPage() {
  const { confirm, notify } = useFeedback();
  const user = useAuthStore((state) => state.user);
  const canManage = user?.role === "ADMIN";
  const { items, loading, reload } = useApi(endpoints.crops.crops);
  const { items: users } = useApi(endpoints.auth.users, { enabled: canManage });
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        planting_date: form.planting_date || null,
        harvest_date: form.harvest_date || null,
      };
      if (editing) await cropsService.updateCrop(editing.id, payload);
      else await cropsService.createCrop(payload);
      notify(`Cultivo «${form.name}» guardado.`);
      setForm(EMPTY);
      setEditing(null);
      setShowForm(false);
      reload();
    } catch (requestError) {
      notify(requestMessage(requestError, "No se pudo guardar el cultivo."), "error");
    } finally {
      setSaving(false);
    }
  };

  const editCrop = (crop) => {
    setEditing(crop);
    setForm({
      name: crop.name || "",
      variety: crop.variety || "",
      scientific_name: crop.scientific_name || "",
      description: crop.description || "",
      planting_date: crop.planting_date || "",
      harvest_date: crop.harvest_date || "",
      status: crop.status || "GROWING",
      assigned_users: crop.assigned_users || [],
    });
    setShowForm(true);
  };

  const deleteCrop = async (crop) => {
    const warning = crop.zones_count
      ? `Este cultivo tiene ${crop.zones_count} zona(s) asociada(s). Al eliminarlo también se desvincularán. ¿Continuar?`
      : `¿Eliminar el cultivo "${crop.name}"?`;
    if (!await confirm(warning)) return;
    try {
      await cropsService.deleteCrop(crop.id);
      notify(`Cultivo «${crop.name}» eliminado.`);
      reload();
    } catch (requestError) {
      notify(requestMessage(requestError, "No se pudo eliminar el cultivo."), "error");
    }
  };

  const closeForm = () => {
    setForm(EMPTY);
    setEditing(null);
    setShowForm(false);
  };

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>Cultivos</h1>
          <p>Registro de especies sembradas y su estado fenológico.</p>
        </div>
        <div className="page-actions">
          <button className="btn btn-ghost" onClick={reload}><RefreshCw size={16} /> Actualizar</button>
          {canManage && <button className="btn btn-primary" onClick={() => { closeForm(); setShowForm(true); }}><Plus size={16} /> Nuevo cultivo</button>}
        </div>
      </header>

      {showForm && (
        <Card title={editing ? "Editar cultivo" : "Registrar cultivo"} subtitle="Completa los datos principales para organizar tu siembra.">
          <div className="create-form-head">
            <span className="form-step"><span>1</span> Información del cultivo</span>
            <button type="button" className="btn btn-ghost" onClick={closeForm}><X size={16} /> Cancelar</button>
          </div>
          <form className="form-grid form-inline create-form" onSubmit={submit}>
            <label>Nombre <span className="required-mark">*</span><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ej. Tomate cherry" /></label>
            <label>Variedad<input value={form.variety} onChange={(e) => setForm({ ...form, variety: e.target.value })} placeholder="Ej. Mónica" /></label>
            <label>Nombre científico<input value={form.scientific_name} onChange={(e) => setForm({ ...form, scientific_name: e.target.value })} placeholder="Ej. Solanum lycopersicum" /></label>
            <label>Fecha de siembra<input type="date" value={form.planting_date} onChange={(e) => setForm({ ...form, planting_date: e.target.value })} /></label>
            <label>Fecha de cosecha<input type="date" value={form.harvest_date} onChange={(e) => setForm({ ...form, harvest_date: e.target.value })} /></label>
            <label>Estado
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                <option value="PLANNED">Planificado</option>
                <option value="GROWING">En crecimiento</option>
                <option value="HARVEST">En cosecha</option>
                <option value="HARVESTED">Cosechado</option>
              </select>
            </label>
            {canManage && <label>Usuarios asignados
              <select
                multiple
                value={form.assigned_users.map(String)}
                onChange={(event) => setForm({
                  ...form,
                  assigned_users: Array.from(event.target.selectedOptions, (option) => option.value),
                })}
              >
                {users.map((assignedUser) => (
                  <option key={assignedUser.id} value={assignedUser.id}>
                    {assignedUser.full_name || assignedUser.username}
                  </option>
                ))}
              </select>
              <small className="muted">Mantén Ctrl/Cmd para seleccionar varios usuarios.</small>
            </label>}
            <label className="form-field-wide">Descripción<textarea rows="3" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Añade notas sobre la siembra, cuidados o características…" /></label>
            <div className="form-actions"><small><span className="required-mark">*</span> Campo obligatorio</small><button className="btn btn-primary" disabled={saving}>{saving ? "Guardando…" : editing ? "Guardar cambios" : "Crear cultivo"} <span>→</span></button></div>
          </form>
        </Card>
      )}

      <Card title="Listado de cultivos" subtitle={loading ? "Cargando…" : `${items.length} registros`}>
        {items.length === 0 && !loading ? (
          <EmptyState title="Aún no hay cultivos" description="Crea el primer cultivo para asociar zonas de monitoreo." />
        ) : (
          <div className="crop-gallery">
              {items.map((crop) => (
                <article key={crop.id} className={`crop-sheet stage-${crop.status}`}>
                  <header><Leaf size={22} /><span>{{ PLANNED: "Planificado", GROWING: "En crecimiento", HARVEST: "En cosecha", HARVESTED: "Cosechado" }[crop.status] || crop.status}</span></header>
                  <h3>{crop.name}</h3><p className="muted">{crop.scientific_name || "Sin nombre científico"}</p>
                  <dl><dt>Variedad</dt><dd>{crop.variety || "Sin especificar"}</dd><dt>Zonas</dt><dd>{crop.zones_count}</dd><dt>Registro</dt><dd>{new Date(crop.created_at).toLocaleDateString("es-CO")}</dd></dl>
                  {canManage && <div className="table-actions">
                    <button className="btn btn-ghost" title="Editar cultivo" onClick={() => editCrop(crop)}><Edit2 size={15} /></button>
                    <button className="btn btn-ghost" title="Eliminar cultivo" onClick={() => deleteCrop(crop)}><Trash2 size={15} /></button>
                  </div>}
                </article>
              ))}
          </div>
        )}
      </Card>
    </div>
  );
}
