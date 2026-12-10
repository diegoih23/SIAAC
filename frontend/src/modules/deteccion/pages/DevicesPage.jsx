import { useState } from "react";
import { Cpu, Plus, RefreshCw, Wifi, X } from "lucide-react";
import Card from "../../../components/ui/Card";
import EmptyState from "../../../components/ui/EmptyState";
import StatusBadge from "../../../components/ui/StatusBadge";
import { useApi } from "../../../hooks/useApi";
import { endpoints } from "../../../api/endpoints";
import detectionService from "../services/detectionService";
import { useFeedback } from "../../../components/ui/Feedback";
import { useAuthStore } from "../../../store/authStore";

const EMPTY = { name: "", device_type: "ESP32", serial_number: "", zone: "" };

export default function DevicesPage() {
  const { run, notify } = useFeedback();
  const canManage = useAuthStore((state) => state.user?.role === "ADMIN");
  const { items, reload, loading } = useApi(endpoints.detection.devices);
  const { items: zones } = useApi(endpoints.crops.zones);
  const [form, setForm] = useState(EMPTY);
  const [showForm, setShowForm] = useState(false);
  const [checkingId, setCheckingId] = useState(null);

  const checkDevice = async (device) => {
    setCheckingId(device.id);
    try {
      const { data } = await detectionService.hardwareStatus(device.id);
      notify(data.ok ? "Dispositivo ONLINE: comunicación física confirmada." : "Dispositivo OFFLINE.", data.ok ? "success" : "error");
    } catch (error) {
      const current = error.response?.data?.device?.status;
      notify(
        current === "OFFLINE"
          ? "Dispositivo OFFLINE: la ESP32 no responde."
          : "No se pudo comprobar el estado del dispositivo.",
        "error",
      );
    } finally {
      setCheckingId(null);
      reload();
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!await run(() => detectionService.createDevice({ ...form, zone: form.zone || null }), "Dispositivo registrado.")) return;
    setForm(EMPTY);
    setShowForm(false);
    reload();
  };

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>Dispositivos</h1>
          <p>ESP32, Raspberry Pi y cámaras registradas en el prototipo.</p>
        </div>
        <div className="page-actions">
          <button className="btn btn-ghost" onClick={reload}><RefreshCw size={16} /> Actualizar</button>
          {canManage && <button className="btn btn-primary" onClick={() => setShowForm((v) => !v)}><Plus size={16} /> Registrar</button>}
        </div>
      </header>

      {showForm && (
        <Card title="Nuevo dispositivo" subtitle="La API key se genera automáticamente al guardar.">
          <div className="create-form-head">
            <span className="form-step"><span>1</span> Configuración del equipo</span>
            <button type="button" className="btn btn-ghost" onClick={() => setShowForm(false)}><X size={16} /> Cancelar</button>
          </div>
          <form className="form-grid form-inline create-form" onSubmit={submit}>
            <label>Nombre <span className="required-mark">*</span><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ej. Cámara entrada norte" /></label>
            <label>Tipo
              <select value={form.device_type} onChange={(e) => setForm({ ...form, device_type: e.target.value })}>
                <option value="ESP32">ESP32</option>
                <option value="RPI">Raspberry Pi</option>
                <option value="CAMERA">Cámara IP</option>
              </select>
            </label>
            <label>Número de serie <span className="required-mark">*</span><input required value={form.serial_number} onChange={(e) => setForm({ ...form, serial_number: e.target.value })} placeholder="Ej. ESP32-001" /></label>
            <label>Zona
              <select value={form.zone} onChange={(e) => setForm({ ...form, zone: e.target.value })}>
                <option value="">Sin zona</option>
                {zones.map((zone) => <option key={zone.id} value={zone.id}>{zone.code} - {zone.name}</option>)}
              </select>
            </label>
            <div className="form-actions"><small><span className="required-mark">*</span> Campo obligatorio</small><button className="btn btn-primary">Registrar dispositivo <span>→</span></button></div>
          </form>
        </Card>
      )}

      <div className="device-grid">
        {items.map((device) => (
          <article className="device-card" key={device.id}>
            <header>
              <span className="device-icon"><Cpu size={22} /></span>
              <StatusBadge status={device.status} label={device.status} />
            </header>
            <h3>{device.name}</h3>
            <p className="muted">{device.device_type_display} · {device.serial_number}</p>
            <dl>
              <div><dt>Zona</dt><dd>{device.zone_name || "—"}</dd></div>
              <div><dt>IP</dt><dd>{device.ip_address || "—"}</dd></div>
              <div><dt>Última señal</dt><dd>{device.last_seen ? new Date(device.last_seen).toLocaleString("es-CO") : "—"}</dd></div>
            </dl>
            {canManage && <footer>
              <button className="btn btn-ghost" disabled={checkingId === device.id} onClick={() => checkDevice(device)}>
                <Wifi size={14} /> {checkingId === device.id ? "Comprobando…" : "Comprobar estado"}
              </button>
            </footer>}
          </article>
        ))}
      </div>

      {items.length === 0 && !loading && <EmptyState title="Sin dispositivos" description="Registra el ESP32 o la Raspberry Pi del prototipo." />}
    </div>
  );
}
