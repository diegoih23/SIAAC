import { Outlet, useLocation } from "react-router-dom";
import { useState } from "react";
import { FeedbackProvider } from "../ui/Feedback";
import SectionNavigation from "./SectionNavigation";
import Topbar from "./Topbar";
import { useTheme } from "../../hooks/useTheme";

export default function AppLayout() {
  const { theme } = useTheme();
  const { pathname } = useLocation();
  const [density, setDensity] = useState(() => localStorage.getItem("siaac-density") === "compact" ? "compact" : "comfortable");
  const [reducedMotion, setReducedMotion] = useState(() => localStorage.getItem("siaac-motion") === "reduce");

  return (
    <div className={`app-shell app-theme-${theme}`} data-view={pathname.slice(1)} data-density={density} data-reduce-motion={reducedMotion}>
      <FeedbackProvider>
      <a className="field-skip" href="#contenido">Saltar al contenido</a>
      <div className="field-masthead">
        <Topbar />
        <SectionNavigation />
      </div>
      <div className="app-main">
        <main className="app-content" id="contenido" tabIndex={-1}>
          <Outlet context={{ density, reducedMotion, changeDensity(value) {
            setDensity(value);
            localStorage.setItem("siaac-density", value);
          }, changeMotion(reduce) {
            setReducedMotion(reduce);
            localStorage.setItem("siaac-motion", reduce ? "reduce" : "system");
          } }} />
        </main>
        <footer className="app-footer">
          SIAAC · Sistema Inteligente de Agricultura Asistida por Computadora
        </footer>
      </div>
      </FeedbackProvider>
    </div>
  );
}
