import { useEffect, useRef, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useAuthStore } from "../../store/authStore";
import {
  Camera,
  Cpu,
  LayoutDashboard,
  Map,
  Radio,
  Siren,
  Sprout,
  Users,
  FileBarChart,
} from "lucide-react";

const sections = [
  {
    title: "Supervisión",
    links: [
      { to: "/dashboard", label: "Tablero", icon: LayoutDashboard },
      { to: "/monitoring", label: "Monitoreo en vivo", icon: Radio },
      { to: "/detection", label: "Detecciones IA", icon: Camera },
    ],
  },
  {
    title: "Gestión",
    links: [
      { to: "/crops", label: "Cultivos", icon: Sprout },
      { to: "/zones", label: "Zonas", icon: Map },
      { to: "/devices", label: "Dispositivos", icon: Cpu },
      { to: "/users", label: "Usuarios y roles", icon: Users },
    ],
  },
  {
    title: "Control",
    links: [
      { to: "/disuasion", label: "Respuesta disuasiva", icon: Siren },
      { to: "/reports", label: "Reportes", icon: FileBarChart },
    ],
  },
];

export default function SectionNavigation() {
  const isAdmin = useAuthStore((state) => state.user?.role === "ADMIN");
  const location = useLocation();
  const tabsRef = useRef(null);
  const currentSection = sections.find((section) => section.links.some((link) => location.pathname === link.to))?.title || sections[0].title;
  const [selectedSection, setSelectedSection] = useState(currentSection);

  useEffect(() => {
    const strip = tabsRef.current;
    let lastWheel = -Infinity;
    let distance = 0;
    let switched = false;
    function slide(event) {
      if (event.ctrlKey || !event.deltaY || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      event.preventDefault();
      const now = performance.now();
      if (now - lastWheel > 160) {
        distance = 0;
        switched = false;
      }
      lastWheel = now;
      distance += event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? strip.clientHeight : 1);
      if (switched || Math.abs(distance) < 12) return;
      switched = true;
      const direction = Math.sign(distance);
      setSelectedSection((title) => {
        const index = sections.findIndex((section) => section.title === title);
        return sections[(index + direction + sections.length) % sections.length].title;
      });
    }
    strip.addEventListener("wheel", slide, { passive: false });
    return () => strip.removeEventListener("wheel", slide);
  }, []);

  useEffect(() => {
    setSelectedSection(currentSection);
  }, [currentSection, location.pathname]);

  const activeSection = sections.find((section) => section.title === selectedSection) || sections[0];

  return (
      <nav className="field-nav" aria-label="Navegación principal">
        <div className="field-groups" ref={tabsRef} role="group" aria-label="Grupos de navegación" title="Cambia de grupo con la rueda o selecciona un botón">
          {sections.map((section, index) => (
            <button
              type="button"
              key={section.title}
              aria-pressed={selectedSection === section.title}
              aria-controls="field-destinations"
              onClick={() => setSelectedSection(section.title)}
            >
              <small aria-hidden="true">0{index + 1}</small>
              <span>{section.title}</span>
            </button>
          ))}
        </div>
        <div className="field-links" id="field-destinations" key={activeSection.title}>
            {activeSection.links.filter(({ to }) => to !== "/users" || isAdmin).map(({ to, label, icon: Icon }) => (
              <NavLink key={to} to={to}>
                <Icon size={18} />
                <span>{label}</span>
              </NavLink>
            ))}
        </div>
      </nav>
  );
}
