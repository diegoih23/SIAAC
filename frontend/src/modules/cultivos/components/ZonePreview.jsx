import { MapPin } from "lucide-react";

export default function ZonePreview({ zone }) {
  const { latitude, longitude } = zone;
  const lat = Number(latitude);
  const lon = Number(longitude);
  const valid = latitude != null && longitude != null && latitude !== "" && longitude !== ""
    && Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
  if (!valid) return <p className="zone-placeholder"><MapPin size={20} /> Sin coordenadas registradas</p>;
  return (
    <div className="zone-map-preview">
      <div className="zone-map-static" role="img" aria-label={`Ubicación registrada de ${zone.name}`}>
        <span className="zone-map-grid" />
        <span className="zone-map-pin"><MapPin size={22} /></span>
        <div className="zone-map-caption">
          <strong>Ubicación registrada</strong>
          <span>{lat.toFixed(6)}, {lon.toFixed(6)}</span>
        </div>
      </div>
    </div>
  );
}
