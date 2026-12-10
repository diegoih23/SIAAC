import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, Map, Radio, RefreshCw } from "lucide-react";
import StatCard from "../../../components/ui/StatCard";
import { useFeedback } from "../../../components/ui/Feedback";
import { requestMessage } from "../../../utils/requestMessage";
import EmptyState from "../../../components/ui/EmptyState";
import { useApi } from "../../../hooks/useApi";
import { useWebSocket } from "../../../hooks/useWebSocket";
import { endpoints } from "../../../api/endpoints";
import { detectionLabel } from "../../../utils/detectionLabels";
import ZoneMonitorCard from "../components/ZoneMonitorCard";
import monitoringService from "../services/monitoringService";
import detectionService from "../../deteccion/services/detectionService";
import useCameraMonitoring from "../hooks/useCameraMonitoring";
import CameraViewer from "../components/CameraViewer";

export default function MonitoringPage() {
  const { notify } = useFeedback();
  const { items: zones, loading, reload } = useApi(endpoints.crops.zones, { params: { is_active: true } });
  const { items: cameras } = useApi(endpoints.monitoring.cameras);
  const { items: devices } = useApi(endpoints.detection.devices, { params: { device_type: "ESP32" } });
  const [readings, setReadings] = useState({});
  const [feed, setFeed] = useState([]);
  const [connected, setConnected] = useState(false);
  const [hardware, setHardware] = useState({});
  const [selectedDeviceId, setSelectedDeviceId] = useState("");
  const hardwarePollRef = useRef(0);
  const selectedDevice = devices.find((device) => String(device.id) === String(selectedDeviceId));
  const camera = useCameraMonitoring(selectedDevice?.id);

  const pollHardware = useCallback(async () => {
    const pollId = ++hardwarePollRef.current;
    setHardware((previous) => Object.fromEntries(
      devices.map((device) => [device.id, { ...previous[device.id], state: "CHECKING" }]),
    ));
    const results = await Promise.all(devices.map(async (device) => {
      try {
        const { data } = await detectionService.hardwareStatus(device.id);
        return [device.id, { ...data, state: data.ok ? "ONLINE" : "OFFLINE", checkedAt: Date.now() }];
      } catch (error) {
        const body = error.response?.data;
        return [device.id, {
          ...(body?.device || {}),
          ok: false,
          state: body?.device?.status === "OFFLINE" ? "OFFLINE" : "UNKNOWN",
          error: body?.error || "Backend no disponible",
          checkedAt: Date.now(),
        }];
      }
    }));
    if (pollId !== hardwarePollRef.current) return;
    setHardware(Object.fromEntries(results));
  }, [devices]);

  useEffect(() => {
    pollHardware();
    const interval = window.setInterval(pollHardware, 15000);
    return () => window.clearInterval(interval);
  }, [pollHardware]);

  const loadLatest = useCallback(async () => {
    try {
      const { data } = await monitoringService.latestReadings();
      const grouped = {};
      data.forEach((reading) => {
        grouped[reading.zone] = grouped[reading.zone] || {};
        grouped[reading.zone][reading.sensor_type] = reading;
      });
      setReadings(grouped);
    } catch (error) {
      notify(requestMessage(error, "No se pudieron actualizar las lecturas de los sensores."), "error");
    }
  }, [notify]);

  useEffect(() => {
    loadLatest();
  }, [loadLatest]);

  const handleMessage = useCallback((message) => {
    if (message.event === "sensor.reading") {
      const reading = message.payload;
      setReadings((prev) => ({
        ...prev,
        [reading.zone]: { ...(prev[reading.zone] || {}), [reading.sensor_type]: reading },
      }));
    }
    if (["detection.event", "device.registered"].includes(message.event)) {
      setFeed((prev) => [message.payload, ...prev].slice(0, 8));
    }
    if (message.event === "device.status") {
      setHardware((prev) => ({
        ...prev,
        [message.payload.id]: {
          ...prev[message.payload.id],
          ok: message.payload.status === "ONLINE",
          state: message.payload.status,
          device: message.payload,
          checkedAt: Date.now(),
        },
      }));
    }
  }, []);

  const { status } = useWebSocket("/ws/monitoring/", { onMessage: handleMessage });
  useEffect(() => setConnected(status === "connected"), [status]);
  useEffect(() => {
    camera.refreshStatus();
    const interval = window.setInterval(camera.refreshStatus, 5000);
    return () => window.clearInterval(interval);
  }, [camera.refreshStatus]);

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>Monitoreo en tiempo real</h1>
          <p>Lecturas de sensores y eventos de las cámaras conectadas.</p>
        </div>
        <div className="page-actions">
          <span className={`conn-pill ${connected ? "on" : "off"}`}><Radio size={14} /> {connected ? "Conectado" : "Desconectado"}</span>
          <button className="btn btn-ghost" onClick={() => { reload(); loadLatest(); }}><RefreshCw size={16} /> Actualizar</button>
        </div>
      </header>

      <div className="stats-grid telemetry-stats">
        <StatCard label="Zonas en pantalla" value={loading ? "—" : zones.length} icon={Map} to="/zones" />
        <StatCard label="Cámaras registradas en la página" value={cameras.length} icon={Camera} />
        <StatCard label="Eventos en esta sesión" value={feed.length} hint="Últimos ocho recibidos" icon={Radio} />
      </div>
      <section className="event-feed">
        <h3>Estado del hardware ESP32</h3>
        {devices.length === 0 && <p className="muted">No hay ESP32 registradas.</p>}
        {devices.map((device) => {
          const probe = hardware[device.id] || { state: "UNKNOWN", device };
          const data = probe?.data || probe?.metadata?.hardware_status;
          const label = { ONLINE: "ONLINE", OFFLINE: "OFFLINE", UNKNOWN: "UNKNOWN", CHECKING: "CHECKING" }[probe.state] || "UNKNOWN";
          return (
            <div className="feed-item" key={device.id}>
              <span className="pulse-dot" />
              <p><strong>{device.name}</strong> · {label} · IP {data?.ip || device.ip_address || "—"}
                <br /><small>MAC {data?.mac || "—"} · RSSI {data?.rssi ?? "—"} dBm · Flash {data?.flash_bytes ?? "—"} · PSRAM {data?.psram_detected ? "disponible" : "no disponible"} · RAM {data?.free_heap ?? "—"} · Cámara {data?.camera || "deshabilitada"} · PIR/buzzer: pendientes de validación</small>
              </p>
              <small>{device.last_seen ? new Date(device.last_seen).toLocaleString("es-CO") : "sin comunicación"}</small>
            </div>
          );
        })}
      </section>
      <section className="event-feed camera-section">
        <div className="camera-selector">
          <div>
            <h3>Monitoreo visual</h3>
            <p className="muted">La cámara utiliza el último JPEG válido del dispositivo seleccionado.</p>
          </div>
          <select value={selectedDeviceId} onChange={(event) => setSelectedDeviceId(event.target.value)} aria-label="Seleccionar dispositivo">
            <option value="">Selecciona un dispositivo</option>
            {devices.map((device) => <option key={device.id} value={device.id}>{device.name} · ID {device.id}</option>)}
          </select>
        </div>
        {selectedDevice ? <CameraViewer device={selectedDevice} camera={camera} onStart={camera.start} onStop={camera.stop} /> : <p className="muted">Selecciona una ESP32 para iniciar el monitoreo.</p>}
      </section>
      <div className="monitor-grid">
        {zones.map((zone) => (
          <ZoneMonitorCard
            key={zone.id}
            zone={zone}
            readings={readings[zone.id]}
            cameras={cameras.filter((camera) => camera.zone === zone.id)}
          />
        ))}
      </div>

      {zones.length === 0 && !loading && (
        <EmptyState title="No hay zonas activas" description="Registra una zona y asigna dispositivos para iniciar el monitoreo." />
      )}

      <section className="event-feed">
        <h3>Últimos eventos</h3>
        {feed.length === 0 ? <p className="muted">Sin eventos recientes.</p> : feed.map((item, index) => (
          <div className="feed-item" key={`${item.id || index}-${index}`}>
            <span className="pulse-dot" />
            <p><strong>{item.object_class_display || detectionLabel(item.object_class) || item.name || "Evento"}</strong> · zona {item.zone_name || item.zone || "—"}</p>
            <small>{item.detected_at ? new Date(item.detected_at).toLocaleTimeString("es-CO") : "ahora"}</small>
          </div>
        ))}
      </section>
    </div>
  );
}
