import { useState } from "react";
import { Download, FileText, Plus, RefreshCw } from "lucide-react";
import Card from "../../../components/ui/Card";
import EmptyState from "../../../components/ui/EmptyState";
import StatusBadge from "../../../components/ui/StatusBadge";
import { useApi } from "../../../hooks/useApi";
import { endpoints } from "../../../api/endpoints";
import reportsService from "../services/reportsService";
import { useFeedback } from "../../../components/ui/Feedback";

const today = new Date().toISOString().slice(0, 10);
const EMPTY = {
  title: "",
  report_type: "GENERAL",
  format: "PDF",
  period_start: `${today}T00:00`,
  period_end: `${today}T23:59`,
  zone: "",
};

export default function ReportsPage() {
  const { run, notify } = useFeedback();
  const { items, reload, loading } = useApi(endpoints.reports.reports);
  const { items: zones } = useApi(endpoints.crops.zones);
  const [form, setForm] = useState(EMPTY);
  const [showForm, setShowForm] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    const response = await run(() => reportsService.create({
      ...form,
      period_start: new Date(form.period_start).toISOString(),
      period_end: new Date(form.period_end).toISOString(),
      zone: form.zone || null,
    }));
    if (!response) return;
    if (response.data.status === "FAILED") notify("No se pudo generar el archivo. Revisa el periodo del reporte.", "error");
    else notify(`Reporte «${form.title}» registrado en el historial.`);
    setForm(EMPTY);
    setShowForm(false);
    reload();
  };

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>Supervisión y reportes</h1>
          <p>Genera reportes PDF o CSV de detecciones, sensores y disuasión.</p>
        </div>
        <div className="page-actions">
          <button className="btn btn-ghost" onClick={reload}><RefreshCw size={16} /> Actualizar</button>
          <button className="btn btn-primary" aria-expanded={showForm} onClick={() => setShowForm((v) => !v)}><Plus size={16} /> {showForm ? "Cerrar formulario" : "Nuevo reporte"}</button>
        </div>
      </header>

      {showForm && (
        <Card title="Preparar un reporte" subtitle="Elige qué resumir, para qué zona y en qué periodo. Usa PDF para compartir o CSV para analizar los datos.">
          <form className="form-grid form-inline" onSubmit={submit}>
            <label>Título<input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
            <label>Tipo
              <select value={form.report_type} onChange={(e) => setForm({ ...form, report_type: e.target.value })}>
                <option value="GENERAL">Resumen general</option>
                <option value="DETECTIONS">Detecciones</option>
                <option value="SENSORS">Sensores</option>
                <option value="DISUASION">Disuasión</option>
              </select>
            </label>
            <label>Formato
              <select value={form.format} onChange={(e) => setForm({ ...form, format: e.target.value })}>
                <option value="PDF">PDF</option>
                <option value="CSV">CSV</option>
              </select>
            </label>
            <label>Zona
              <select value={form.zone} onChange={(e) => setForm({ ...form, zone: e.target.value })}>
                <option value="">Todas</option>
                {zones.map((zone) => <option key={zone.id} value={zone.id}>{zone.code} - {zone.name}</option>)}
              </select>
            </label>
            <label>Desde<input required type="datetime-local" value={form.period_start} onChange={(e) => setForm({ ...form, period_start: e.target.value })} /></label>
            <label>Hasta<input required min={form.period_start} type="datetime-local" value={form.period_end} onChange={(e) => setForm({ ...form, period_end: e.target.value })} /></label>
            <button className="btn btn-primary">Generar</button>
          </form>
        </Card>
      )}

      <Card title="Historial de reportes" subtitle={loading ? "Cargando…" : `${items.length} reportes`}>
        {items.length === 0 && !loading ? (
          <EmptyState title="Sin reportes generados" description="Crea un reporte para descargar la información del periodo." />
        ) : (
          <div className="report-library">
              {items.map((report) => (
                <article className="report-file" key={report.id}>
                  <header><span className="file-format"><FileText size={17} /> {report.format}</span><StatusBadge status={report.status} label={report.status_display} /></header>
                  <h3>{report.title}</h3><p>{report.report_type_display} · {report.zone ? `Zona ${report.zone}` : "Todas las zonas"}</p>
                  <small>{new Date(report.period_start).toLocaleDateString("es-CO")} – {new Date(report.period_end).toLocaleDateString("es-CO")}</small>
                    {report.file_url ? (
                      <a className="btn btn-secondary" href={report.file_url} target="_blank" rel="noreferrer" title="Descargar"><Download size={18} /> Descargar {report.format}</a>
                    ) : (
                      <small>Archivo no disponible</small>
                    )}
                </article>
              ))}
          </div>
        )}
      </Card>
    </div>
  );
}
