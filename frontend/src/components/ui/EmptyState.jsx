import { ScanLine } from "lucide-react";

export default function EmptyState({ title = "Sin datos", description, action }) {
  return (
    <div className="empty-state">
      <ScanLine className="empty-icon" aria-hidden="true" size={26} />
      <h4>{title}</h4>
      {description && <p>{description}</p>}
      {action}
    </div>
  );
}
