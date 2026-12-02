import { useState } from "react";
import { Link } from "react-router-dom";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { Bell, Camera, Cpu, Grid2X2, Leaf, List, Map, Siren } from "lucide-react";
import Card from "../../../components/ui/Card";
import StatCard from "../../../components/ui/StatCard";
import { useApi } from "../../../hooks/useApi";
import { endpoints } from "../../../api/endpoints";
import { detectionLabel } from "../../../utils/detectionLabels";

export default function DashboardPage() {
  const { data: summary, loading } = useApi(endpoints.reports.dashboard);
  const [compact, setCompact] = useState(false);

  return (
    <div className="page field-dashboard">
      <header className="page-header field-cover">
        <div>
          <span className="field-kicker">Observatorio agrícola</span>
          <h1>Tablero general</h1>
          <p>Resumen operativo de las últimas 24 horas.</p>
          <Link to="/monitoring" className="btn btn-primary"><span aria-hidden="true">↗</span> Ver monitoreo en vivo</Link>
        </div>
      </header>

      {loading && <p className="muted">Cargando indicadores…</p>}

      <section aria-labelledby="indicadores">
        <div className="field-section-heading">
          <h2 id="indicadores">Indicadores de campo</h2>
          <div className="field-groups" role="group" aria-label="Presentación de los indicadores">
            <button type="button" aria-pressed={!compact} onClick={() => setCompact(false)}><Grid2X2 size={16} /> Tarjetas</button>
            <button type="button" aria-pressed={compact} onClick={() => setCompact(true)}><List size={16} /> Lista</button>
          </div>
        </div>
      <div className={`stats-grid${compact ? " field-ledger" : ""}`}>
        <StatCard to="/zones" label="Zonas activas" value={summary?.zones?.active ?? "—"} hint={`${summary?.zones?.total ?? 0} zonas registradas`} icon={Map} />
        <StatCard to="/crops" label="Cultivos" value={summary?.crops ?? "—"} hint="Especies en seguimiento" accent="lime" icon={Leaf} />
        <StatCard to="/detection" label="Detecciones 24 h" value={summary?.detections_24h ?? "—"} hint="Eventos generados por YOLO" accent="orange" icon={Camera} />
        <StatCard to="/devices" label="Dispositivos en línea" value={`${summary?.devices?.online ?? 0}/${summary?.devices?.total ?? 0}`} hint="ESP32 · Raspberry Pi · cámaras" accent="blue" icon={Cpu} />
        <StatCard to="/disuasion" label="Activaciones disuasivas" value={summary?.disuasions_24h ?? "—"} hint="Sirenas y luces" accent="red" icon={Siren} />
        <StatCard to="/notifications" label="Sin leer" value={summary?.unread_notifications ?? "—"} hint="Notificaciones pendientes" accent="slate" icon={Bell} />
      </div>
      </section>

      <div className="grid-2">
        <Card title="Clases detectadas (24 h)" subtitle="Top 5 de objetos identificados por YOLO" actions={<Link className="btn btn-ghost" to="/detection">Ver detecciones ↗</Link>}>
          {summary?.top_classes_24h?.length ? (
            <div style={{ width: "100%", height: 260 }}>
              <ResponsiveContainer>
                  <BarChart data={summary.top_classes_24h.map((item) => ({ ...item, object_class_label: detectionLabel(item.object_class) }))}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="object_class_label" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip contentStyle={{ background: "var(--surface)", borderColor: "var(--border)" }} itemStyle={{ color: "var(--text)" }} />
                  <Bar dataKey="total" fill="var(--green-700)" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="muted">Sin detecciones en el periodo.</p>
          )}
        </Card>

        <Card title="Eventos recientes" subtitle="Últimas detecciones registradas" actions={<Link className="btn btn-ghost" to="/detection">Ver historial ↗</Link>}>
          {summary?.recent_events?.length ? (
            <ul className="recent-list">
              {summary.recent_events.map((event) => (
                <li key={event.id}>
                  <span className="event-dot" />
                  <div>
                    <strong>{detectionLabel(event.object_class)}</strong>
                    <p>{event.zone__name} · {Math.round(event.confidence * 100)}%</p>
                  </div>
                  <small>{new Date(event.detected_at).toLocaleTimeString("es-CO")}</small>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Sin eventos recientes.</p>
          )}
        </Card>
      </div>
    </div>
  );
}
