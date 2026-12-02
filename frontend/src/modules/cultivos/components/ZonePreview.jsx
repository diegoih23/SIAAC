import { MapPin } from "lucide-react";

export default function ZonePreview({ zone }) {
  const { latitude, longitude } = zone;
  const lat = Number(latitude);
  const lon = Number(longitude);
  const valid = latitude != null && longitude != null && latitude !== "" && longitude !== ""
    && Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
  if (!valid) return <p className="zone-placeholder"><MapPin size={20} /> Sin coordenadas registradas</p>;
  const params = new URLSearchParams({
    bbox: [Math.max(-180, lon - .007), Math.max(-90, lat - .004), Math.min(180, lon + .007), Math.min(90, lat + .004)].join(","),
    layer: "mapnik", marker: `${lat},${lon}`,
  });
  return (
    <div className="zone-map-preview">
      <iframe title={`Mapa de ${zone.name}`} loading="lazy" src={`https://www.openstreetmap.org/export/embed.html?${params}`} />
      <a href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=16/${lat}/${lon}`} target="_blank" rel="noreferrer">Abrir mapa de {zone.name} ↗</a>
    </div>
  );
}
