import { Droplet, Eye, Radio, Sprout, Sun, Thermometer } from "lucide-react";

const LABELS = {
  PIR: { label: "Movimiento", unit: "", icon: Eye },
  TEMP: { label: "Temperatura", unit: "°C", icon: Thermometer },
  HUM: { label: "Humedad", unit: "%", icon: Droplet },
  SOIL: { label: "Suelo", unit: "%", icon: Sprout },
  LIGHT: { label: "Luz", unit: "lx", icon: Sun },
};

export default function SensorTile({ type, value, unit }) {
  const meta = LABELS[type] || { label: type, unit, icon: Radio };
  const Icon = meta.icon;
  return (
    <div className={`sensor-tile ${type === "PIR" && value > 0 ? "sensor-alert" : ""}`}>
      <Icon className="sensor-icon" size={18} aria-hidden="true" />
      <div>
        <small>{meta.label}</small>
        <strong>{value ?? "—"}{meta.unit}</strong>
      </div>
    </div>
  );
}
