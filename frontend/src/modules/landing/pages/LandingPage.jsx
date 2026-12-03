import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, Camera, Cpu, Leaf, LogIn, Moon, Radio, ScanLine, ShieldCheck, Sun, Volume2, Wifi, Zap } from "lucide-react";
import { Link } from "react-router-dom";
import { gsap } from "gsap";
import { Observer } from "gsap/Observer";
import { MotionPathPlugin } from "gsap/MotionPathPlugin";
import { useAuthStore } from "../../../store/authStore";
import { useTheme } from "../../../hooks/useTheme";
import { BuhoVigilante, LogoSiaac } from "../../../components/ui/BrandArtwork";
import "./landing.css";

gsap.registerPlugin(Observer, MotionPathPlugin);

const SCENES = [
  {
    id: "field", number: "01", label: "El campo despierta", eyebrow: "SIAAC / SISTEMA VIVO",
    title: [["El", "campo"], ["despierta."]], description: "Inteligencia artificial que observa el cultivo, entiende cada señal y responde antes de que el problema crezca.",
  },
  {
    id: "observe", number: "02", label: "Percepción continua", eyebrow: "01 / FUNCIONAMIENTO",
    title: [["Una", "señal."], ["Una", "decisión."]], description: "El PIR despierta la zona, la cámara aporta contexto y YOLO convierte una presencia en evidencia.",
  },
  {
    id: "hardware", number: "03", label: "Arquitectura física", eyebrow: "02 / COMPONENTES",
    title: [["La", "tecnología"], ["toma", "forma."]], description: "ESP32-S3, sensor PIR, cámara IR-CUT y buzzer: piezas reales conectadas en una respuesta visible.",
  },
  {
    id: "response", number: "04", label: "Respuesta inteligente", eyebrow: "03 / INTELIGENCIA + ALERTA",
    title: [["Ver.", "Entender."], ["Actuar."]], description: "La imagen se transforma en una alerta, el buzzer responde y el evento queda trazado en el historial.",
  },
  {
    id: "quality", number: "05", label: "Diseñado para confiar", eyebrow: "04 / ATRIBUTOS DE CALIDAD",
    title: [["Diseñado", "para"], ["confiar."]], description: "Una plataforma clara, trazable y preparada para acompañar cada decisión del cultivo.",
  },
];

const DEVICES = [
  { id: "pir", label: "PIR", note: "campo de detección", icon: Radio, tone: "violet" },
  { id: "camera", label: "IR-CUT", note: "evidencia visual", icon: Camera, tone: "lime" },
  { id: "esp32", label: "ESP32-S3", note: "procesamiento", icon: Cpu, tone: "cyan" },
  { id: "buzzer", label: "BUZZER", note: "respuesta sonora", icon: Volume2, tone: "amber" },
];

function DeviceGraphic({ id }) {
  if (id === "esp32") return <svg className="device-graphic board-graphic" viewBox="0 0 80 54" aria-hidden="true"><rect x="4" y="5" width="63" height="44" rx="5" /><rect className="graphic-chip" x="25" y="18" width="23" height="16" rx="2" /><path d="M10 14h13m-13 8h10m37-8h8m-8 8h8M16 42h12m22 0h16M18 10v8m42 18v8" /><circle cx="13" cy="39" r="2" /><circle cx="20" cy="39" r="2" /><path className="graphic-antenna" d="M54 15c12 0 12 15 0 15" /></svg>;
  if (id === "pir") return <svg className="device-graphic pir-graphic" viewBox="0 0 80 54" aria-hidden="true"><path className="pir-cone-graphic" d="M39 25 11 48h57Z" /><circle cx="40" cy="22" r="16" /><circle className="pir-lens" cx="40" cy="22" r="8" /><path d="M27 10c8-8 19-8 27 0M20 4c12-10 28-10 40 0" /></svg>;
  if (id === "camera") return <svg className="device-graphic camera-graphic" viewBox="0 0 80 54" aria-hidden="true"><rect x="8" y="13" width="64" height="34" rx="7" /><path d="M17 13 23 7h17l5 6" /><circle cx="40" cy="30" r="14" /><circle className="camera-lens" cx="40" cy="30" r="8" /><circle cx="43" cy="27" r="2" /><path className="camera-glint" d="m50 18 7 5" /></svg>;
  return <svg className="device-graphic buzzer-graphic" viewBox="0 0 80 54" aria-hidden="true"><circle cx="39" cy="27" r="18" /><circle className="buzzer-core" cx="39" cy="27" r="9" /><path d="M20 13 11 7M20 41l-9 6M61 13l9-6M61 41l9 6M39 5V1M39 49v4" /></svg>;
}

function Logo({ onHome }) {
  return <Link to="/" onClick={onHome} className="landing-brand"><LogoSiaac /><span><strong>SIAAC</strong><small>agricultura inteligente · vigilancia activa</small></span></Link>;
}

function FieldArtwork({ scene }) {
  return <div className="cinematic-art" aria-label="Escenario tecnológico agrícola">
    <div className="art-sun" /><div className="art-mountain mountain-far" /><div className="art-mountain mountain-near" />
    <div className="art-crop crop-left"><i /><i /><i /><i /></div><div className="art-crop crop-right"><i /><i /><i /></div>
    <div className="art-lamp"><span /><i /></div>
    <div className="sensor-pod"><span className="device-glyph pir-glyph"><Radio size={22} /></span><span><b>Sensor PIR</b><small>detección de movimiento</small></span><strong>ESPERA</strong><div className="sensor-wave wave-one" /><div className="sensor-wave wave-two" /></div>
    <div className="camera-pod"><span className="device-glyph camera-glyph"><Camera size={21} /></span><span><b>Cámara IR-CUT</b><small>captura de evidencia</small></span><i /></div>
     <div className={`recognition-frame ${scene === 3 ? "is-alert" : ""}`}><span>ANIMAL / 01</span><b>{scene === 3 ? "ALERTA" : "YOLO 11 · 0.94"}</b><i /></div>
     <div className="observe-flow" aria-label="Flujo de observación">
       <span className="observe-flow-label"><i /> FLUJO DE OBSERVACIÓN</span>
       <div className="observe-flow-track"><b>PIR</b><i /><b>IR-CUT</b><i /><b>YOLO</b></div>
       <small>señal · evidencia · decisión</small>
     </div>
    <div className="art-wires"><svg viewBox="0 0 600 310" role="presentation"><path d="M55 252 C130 210 155 120 252 155 S382 260 520 104" /><path d="M150 286 C245 228 270 64 405 126 S475 176 560 190" /><path d="M70 130 C210 70 280 170 390 74" /></svg><i /><i /><i /></div>
    <div className="data-packet packet-one">PIR → CAM</div><div className="data-packet packet-two">YOLO / JSON</div>
    <div className="art-status"><i /> {scene === 3 ? "ALERTA ENVIADA" : "SISTEMA ONLINE"} <small>MQTT · 24/7</small></div>
  </div>;
}

function HardwareStage({ selected, onSelect }) {
  const details = {
    esp32: ["ESP32-S3", "Controlador central", "recibe señales, procesa y coordina la respuesta", Cpu, "procesando"],
    pir: ["Sensor PIR", "Detección de movimiento", "identifica cambios térmicos en el campo de cobertura", Radio, "en espera"],
    camera: ["Cámara IR-CUT", "Captura de evidencia", "aporta imagen visible e infrarroja para el análisis", Camera, "lista"],
    buzzer: ["Buzzer", "Respuesta sonora", "emite la alerta local cuando se confirma una presencia", Volume2, "silenciado"],
  };
  const [name, role, description, SelectedIcon, state] = details[selected];
  return <div className="hardware-stage">
    <div className="hardware-map" aria-label="Arquitectura interactiva del nodo SIAAC">
      <svg className="hardware-connections" viewBox="0 0 760 500" role="presentation">
         <path className="connection-track" d="M190 156 C220 156 218 195 243 195" />
         <path className="connection-track" d="M570 156 C540 156 542 195 517 195" />
         <path className="connection-track" d="M190 419 C220 419 218 305 243 305" />
         <path className="connection-track" d="M570 419 C540 419 542 305 517 305" />
        <circle className="connection-pulse pulse-a" r="5" cx="0" cy="0" /><circle className="connection-pulse pulse-b" r="5" cx="0" cy="0" />
      </svg>
      <div className="circuit-board" role="img" aria-label="Representación ilustrativa del ESP32-S3">
        <span className="board-label">SIAAC / CONTROLADOR</span><strong>ESP32-S3</strong>
        <svg viewBox="0 0 270 180" aria-hidden="true">
          <rect x="7" y="7" width="256" height="166" rx="10" /><path className="pcb-trace" d="M25 35h52v28h34m-86 48h42v-28h44m73-48h57v35h-38m38 53h-55v-25h-38m-34-50v83m47-73v25m-80 31h35" />
          <rect className="microchip" x="92" y="62" width="86" height="52" rx="4" /><path className="chip-lines" d="M102 73h66m-66 12h66m-66 12h45" />
          <path className="antenna" d="M204 40c30 0 30 38 0 38m8-30c17 0 17 22 0 22m-8-8c5 0 5 7 0 7" />
          <circle className="board-led led-green" cx="34" cy="145" r="5" /><circle className="board-led led-amber" cx="54" cy="145" r="5" />
          {[...Array(8)].map((_, index) => <circle className="board-pin" key={index} cx={22 + index * 31} cy="20" r="3" />)}
        </svg>
        <small>placa ilustrativa · modelo físico por definir</small>
      </div>
      {DEVICES.map(({ id, note, icon: Icon, tone }, index) => <button type="button" key={id} aria-pressed={selected === id} className={`component-card node-${index} ${tone} ${selected === id ? "selected" : ""}`} onClick={() => onSelect(id)}>
        <span className="component-icon"><DeviceGraphic id={id} /><Icon size={16} /></span><span className="component-copy"><b>{id === "esp32" ? "ESP32-S3" : id === "pir" ? "Sensor PIR" : id === "camera" ? "Cámara IR-CUT" : "Buzzer"}</b><small>{note}</small><em><i /> {selected === id ? "demostración activa" : "conectado"}</em></span>
      </button>)}
    </div>
    <div className="hardware-readout"><span><i /> COMPONENTE SELECCIONADO</span><b><SelectedIcon size={16} /> {name}</b><strong>{role}</strong><small>{description}</small><em>estado simulado: {state}</em></div>
  </div>;
}

function ResponseStage() {
  return <div className="response-stage">
    <div className="response-camera"><span className="demo-scene">DEMOSTRACIÓN SIMULADA</span><Camera size={23} /><span>CAPTURA / 00:04:21</span><div className="demo-animal" aria-label="Animal de ejemplo">◒</div><div className="mini-box" /></div>
    <div className="response-arrow"><ScanLine size={20} /><b>analizar</b><i /></div>
    <div className="response-notification"><span className="notification-icon"><Zap size={20} /></span><div><b>Presencia detectada</b><small>zona norte · confianza 94%</small></div><strong>AHORA</strong></div>
    <div className="buzzer-waves"><Volume2 size={23} /><i /><i /><i /></div>
    <div className="event-log"><span><i /> HISTORIAL SIMULADO</span><b>animal / 01</b><small>respuesta activada · guardado</small></div>
  </div>;
}

function QualityStage({ onMetricFocus }) {
  const goals = [
    ["90%", "Adecuación funcional", "detecciones correctas", "functional"],
    ["≤ 3 s", "Eficiencia de desempeño", "respuesta promedio máxima", "performance"],
    ["95%", "Fiabilidad", "disponibilidad mínima", "reliable"],
  ];
  return <div className="quality-stage" aria-label="Objetivos de calidad del proyecto">
    <div className="quality-stage-heading"><span><i /> OBJETIVOS DE CALIDAD</span><small>referencia ISO/IEC 25010 · no son resultados certificados</small></div>
    <div className="quality-goal-grid">{goals.map(([value, label, note, id], index) => <button type="button" className={`quality-goal goal-${index}`} key={id} onMouseEnter={() => onMetricFocus(id)} onMouseLeave={() => onMetricFocus(null)} onFocus={() => onMetricFocus(id)} onBlur={() => onMetricFocus(null)}><div className="goal-ring"><b>{value}</b><i /></div><span>{label}</span><small>{note}</small></button>)}</div>
    <div className="quality-stage-note"><Zap size={15} /> metas del proyecto · validar en campo</div>
  </div>;
}

function ReactiveTitle({ item, onWordClick }) {
  return <h1 aria-label={item.title.flat().join(" ")}>
    {item.title.map((line, lineIndex) => <span className={`title-line ${lineIndex === item.title.length - 1 ? "title-accent" : ""}`} key={line.join("-")}>
      {line.map((word) => <span className="title-word" data-title-word={word} key={word} onClick={(event) => onWordClick(word, event.currentTarget)}>
        {[...word].map((character, index) => <span className="title-char" aria-hidden="true" key={`${character}-${index}`}>{character}</span>)}
      </span>)}
    </span>)}
  </h1>;
}

function SceneContent({ index, onSceneRequest, onWordClick, onMetric }) {
  const item = SCENES[index];
  return <div className={`scene-copy scene-copy-${item.id}`} data-scene-copy={index}>
    <span className="cinematic-eyebrow">{item.eyebrow}<i /></span>
    {index === 0 && <div className="siaac-wordmark" aria-label="SIAAC">{["S", "I", "A", "A", "C"].map((letter, letterIndex) => <span key={`${letter}-${letterIndex}`}>{letter}</span>)}</div>}
    <ReactiveTitle item={item} onWordClick={onWordClick} /><p>{item.description}</p>
    {index === 0 && <div className="hero-actions"><Link className="primary-action" to="/login"><LogIn size={17} /> Iniciar sesión</Link><Link className="secondary-action" to="/login?mode=register">Registrarse <span>↗</span></Link></div>}
    {index === 1 && <div className="scene-steps"><span><b>01</b> DETECTAR <small>el campo despierta</small></span><span><b>02</b> ENTENDER <small>la escena toma sentido</small></span></div>}
    {index === 2 && <div className="scene-steps"><span><b>04</b> piezas físicas <small>una arquitectura trazable</small></span><span><b>∞</b> conexiones <small>flujo de datos continuo</small></span></div>}
    {index === 3 && <div className="hero-actions"><Link className="primary-action" to="/login"><LogIn size={17} /> Abrir el sistema</Link><button type="button" className="secondary-action" onClick={() => onSceneRequest(4)}>Ver atributos <ArrowRight size={15} /></button></div>}
     {index === 4 && <div className="quality-intro"><b>Calidad verificable, no asumida.</b><span>Los atributos se alinean con ISO/IEC 25010 y expresan objetivos del proyecto pendientes de validación en campo.</span></div>}
    <span className="scene-tag"><Leaf size={13} /> {item.label}</span>
  </div>;
}

export default function LandingPage() {
  const { theme, toggleTheme } = useTheme();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const rootRef = useRef(null);
  const stageRef = useRef(null);
  const owlRef = useRef(null);
  const timelineRef = useRef(null);
  const sceneRef = useRef(0);
  const busyRef = useRef(false);
  const owlFlightRef = useRef(null);
  const reducedRef = useRef(false);
  const pointerFrameRef = useRef(0);
  const charSettersRef = useRef(new WeakMap());
  const eyeSettersRef = useRef(null);
  const [scene, setScene] = useState(0);
  const [selected, setSelected] = useState("esp32");
  const [activeMetric, setActiveMetric] = useState(null);
  const [owlTransitioning, setOwlTransitioning] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const particles = useMemo(() => Array.from({ length: 24 }, (_, i) => ({ left: `${(i * 41) % 100}%`, top: `${(i * 67) % 100}%`, delay: `${(i % 7) * .4}s` })), []);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    reducedRef.current = reduced;
    setReducedMotion(reduced);
    const root = rootRef.current;
    if (!root) return undefined;
    gsap.set(root.querySelectorAll(".sensor-pod,.camera-pod,.recognition-frame,.art-wires,.observe-flow"), { autoAlpha: 0 });
    if (reduced || window.matchMedia("(pointer: coarse)").matches) return undefined;
    const observer = Observer.create({
      target: root, type: "wheel", tolerance: 16, preventDefault: true,
      onDown: () => transitionTo(sceneRef.current + 1),
      onUp: () => transitionTo(sceneRef.current - 1),
    });
    return () => observer.kill();
  }, []);

  const transitionTo = useCallback((next) => {
    if (busyRef.current || next < 0 || next >= SCENES.length) return;
    const current = sceneRef.current;
    if (next === current) return;
    if (reducedRef.current) {
      sceneRef.current = next;
      setScene(next);
      const reducedRoot = rootRef.current;
      if (reducedRoot) {
        gsap.set(reducedRoot.querySelector(".hardware-stage"), { autoAlpha: next === 2 ? 1 : 0, pointerEvents: next === 2 ? "auto" : "none" });
        gsap.set(reducedRoot.querySelector(".response-stage"), { autoAlpha: next === 3 ? 1 : 0, pointerEvents: next === 3 ? "auto" : "none" });
        gsap.set(reducedRoot.querySelector(".quality-stage"), { autoAlpha: next === 4 ? 1 : 0, pointerEvents: next === 4 ? "auto" : "none" });
        gsap.set(reducedRoot.querySelector(".sensor-pod"), { autoAlpha: next === 1 ? 1 : 0 });
        gsap.set(reducedRoot.querySelector(".camera-pod"), { autoAlpha: next === 1 ? 1 : 0 });
        gsap.set(reducedRoot.querySelector(".recognition-frame"), { autoAlpha: next === 3 ? 1 : 0 });
        gsap.set(reducedRoot.querySelector(".art-wires"), { autoAlpha: next === 1 ? 1 : 0 });
        gsap.set(reducedRoot.querySelector(".observe-flow"), { autoAlpha: next === 1 ? 1 : 0 });
      }
      return;
    }
    busyRef.current = true;
    setOwlTransitioning(true);
    const direction = next > current ? 1 : -1;
    // The destination is the active scene for navigation immediately; the
    // timeline controls how much of it is revealed visually.
    sceneRef.current = next;
    setScene(next);
    const stage = stageRef.current;
    const owlAnchor = owlRef.current;
    const owlFlight = owlFlightRef.current;
    timelineRef.current?.kill();
    const copies = stage.querySelectorAll("[data-scene-copy]");
    const hardware = stage.querySelector(".hardware-stage");
    const response = stage.querySelector(".response-stage");
    const quality = stage.querySelector(".quality-stage");
    const exclusiveStages = [hardware, response, quality].filter(Boolean);
    const ambientSystems = stage.querySelectorAll(".sensor-pod,.camera-pod,.recognition-frame,.art-wires,.observe-flow");
    // Keep a single information layer active. The landscape remains
    // persistent, but previous scene content never stacks with the next one.
    gsap.killTweensOf([...copies, ...exclusiveStages]);
    gsap.set(copies, { display: "none", autoAlpha: 0, clearProps: "clipPath,y,transform,opacity" });
    gsap.set(exclusiveStages, { autoAlpha: 0, pointerEvents: "none", clearProps: "x,scale" });
    gsap.set(ambientSystems, { autoAlpha: 0, clearProps: "x,y,scale,opacity" });
    const finish = () => {
      gsap.set(copies, { display: "none", autoAlpha: 0, clearProps: "clipPath,y,transform" });
      gsap.set(nextCopy, { display: "block", autoAlpha: 1, clearProps: "clipPath,y,transform" });
      gsap.set(hardware, { autoAlpha: next === 2 ? 1 : 0, pointerEvents: next === 2 ? "auto" : "none", clearProps: "x,scale" });
      gsap.set(response, { autoAlpha: next === 3 ? 1 : 0, pointerEvents: next === 3 ? "auto" : "none", clearProps: "x" });
      gsap.set(quality, { autoAlpha: next === 4 ? 1 : 0, pointerEvents: next === 4 ? "auto" : "none", clearProps: "x" });
       gsap.set([".art-mountain", ".art-crop", ".art-wires", ".sensor-pod", ".camera-pod", ".recognition-frame"], { clearProps: "x,y,xPercent,yPercent,rotation,rotationX,scale,opacity" });
       setOwlTransitioning(false);
       busyRef.current = false;
    };
    const tl = gsap.timeline({ defaults: { ease: "power3.inOut", overwrite: "auto" }, onComplete: finish });
    timelineRef.current = tl;
    const nextCopy = stage.querySelector(`[data-scene-copy="${next}"]`);
    tl.set(nextCopy, { display: "block", clipPath: direction > 0 ? "inset(0 0 100% 0)" : "inset(100% 0 0 0)", y: direction * 45, opacity: 0 })
      .to(nextCopy, { clipPath: "inset(0 0 0% 0)", y: 0, autoAlpha: 1, duration: .86 }, .2)
      .fromTo(nextCopy.querySelectorAll(".title-word"), { yPercent: 110, opacity: 0, letterSpacing: ".08em" }, { yPercent: 0, opacity: 1, letterSpacing: "0em", duration: .56, stagger: .055, ease: "power4.out" }, .38)
      .fromTo(nextCopy.querySelector("p"), { y: 22, opacity: 0 }, { y: 0, opacity: 1, duration: .45 }, .72)
      .fromTo(nextCopy.querySelectorAll(".scene-steps span,.quality-metrics span,.scene-tag,.hero-actions"), { y: 16, opacity: 0 }, { y: 0, opacity: 1, duration: .42, stagger: .06 }, .82)
      .to(".art-mountain", { xPercent: direction * -9, scale: 1.08, duration: 1.15 }, 0)
      .to(".art-crop", { xPercent: direction * 13, rotation: direction * 3, duration: .9 }, 0)
      .to(".art-wires", { autoAlpha: next === 1 ? 1 : 0, scale: next === 1 ? 1 : .75, duration: .65 }, .35)
      .to(".observe-flow", { autoAlpha: next === 1 ? 1 : 0, y: next === 1 ? 0 : 16, duration: .55 }, .35)
      .to(".sensor-pod", { autoAlpha: next === 1 ? 1 : 0, x: direction * (next === 1 ? 70 : -30), y: next === 1 ? -35 : 20, scale: next === 1 ? 1.18 : .9, duration: .8 }, .08)
      .to(".camera-pod", { autoAlpha: next === 1 ? 1 : 0, x: direction * (next === 1 ? 70 : -30), y: next === 1 ? -35 : 20, scale: next === 1 ? 1.18 : .9, duration: .8 }, .08)
      .to(".recognition-frame", { autoAlpha: next === 3 ? 1 : 0, scale: next === 3 ? 1.18 : .7, duration: .7 }, .32)
       .to(hardware, { autoAlpha: next === 2 ? 1 : 0, x: next === 2 ? 0 : direction * 55, duration: .75 }, .3)
      .to(response, { autoAlpha: next === 3 ? 1 : 0, x: next === 3 ? 0 : direction * 90, duration: .7 }, .3)
       .to(quality, { autoAlpha: next === 4 ? 1 : 0, x: next === 4 ? 0 : direction * 70, duration: .8 }, .25);
    if (owlAnchor && owlFlight) {
       const stageRect = stage.getBoundingClientRect();
        // Keep the anchor inside its reserved column. The visible movement
        // belongs to the flight layer, so the owl never crosses the copy
        // column while the next scene is being introduced.
        const owlTargets = [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }];
       const target = owlTargets[next];
       const targetX = target.x * stageRect.width;
       const targetY = target.y * stageRect.height;
       const wings = owlFlight.querySelector(".mascot-wings");
       tl.set(owlFlight, { x: 0, y: 0, rotation: 0, scale: 1 }, 0)
         .to(owlFlight, { x: -direction * 8, y: 7, rotation: direction * 3, duration: .2, ease: "power2.out" }, 0)
         .to(wings, { rotation: direction * 8, scaleY: .78, duration: .24, ease: "power2.out" }, .08)
         .to(owlFlight, { motionPath: { path: [{ x: direction * 18, y: -18 }, { x: direction * 48, y: -42 }, { x: direction * 78, y: -8 }, { x: direction * 34, y: 0 }], curviness: 1.35 }, rotation: direction * -4, duration: 1.18, ease: "power2.inOut" }, .2)
         .to(owlAnchor, { x: targetX, y: targetY, duration: 1.45, ease: "power3.out" }, .2)
         .to(wings, { rotation: 0, scaleY: 1, duration: .35, ease: "elastic.out(1,.5)" }, 1.28)
         .to(owlFlight, { x: 0, y: 0, rotation: 0, duration: .4, ease: "power3.out" }, 1.35);
    }
    if (next === 3) tl.to(".buzzer-waves i", { scale: 1.6, opacity: .1, stagger: .12, repeat: 2, yoyo: true, duration: .3 }, .8);
  }, []);

  useEffect(() => () => {
    timelineRef.current?.kill();
    gsap.killTweensOf(rootRef.current?.querySelectorAll("*") || []);
  }, []);

  useEffect(() => {
    const handler = (event) => {
      if (["INPUT", "TEXTAREA", "SELECT"].includes(event.target.tagName) || event.target.isContentEditable) return;
      if (event.key === "ArrowDown" || event.key === "PageDown") { event.preventDefault(); transitionTo(sceneRef.current + 1); }
      if (event.key === "ArrowUp" || event.key === "PageUp") { event.preventDefault(); transitionTo(sceneRef.current - 1); }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [transitionTo]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const eyes = root.querySelectorAll(".persistent-owl .mascot-eye");
    const eyeX = [...eyes].map((eye) => gsap.quickTo(eye, "x", { duration: .28, ease: "power2.out" }));
    const eyeY = [...eyes].map((eye) => gsap.quickTo(eye, "y", { duration: .28, ease: "power2.out" }));
    eyeSettersRef.current = { eyeX, eyeY };
    const resetCharacters = () => {
      root.querySelectorAll(".title-char").forEach((character) => {
        const setters = charSettersRef.current.get(character);
        setters?.y(0);
        setters?.scale(1);
        character.style.setProperty("--char-glow", "0");
      });
    };
    const onPointer = (event) => {
      if (window.matchMedia("(pointer: coarse)").matches) return;
      const x = (event.clientX / window.innerWidth - .5) * 2;
      const y = (event.clientY / window.innerHeight - .5) * 2;
      root.style.setProperty("--pointer-x", `${x}`);
      root.style.setProperty("--pointer-y", `${y}`);
      if (!pointerFrameRef.current) pointerFrameRef.current = requestAnimationFrame(() => {
        pointerFrameRef.current = 0;
        const activeCopy = root.querySelector(`[data-scene-copy="${sceneRef.current}"]`);
        activeCopy?.querySelectorAll(".title-char").forEach((character) => {
          const rect = character.getBoundingClientRect();
          const distance = Math.hypot(event.clientX - (rect.left + rect.width / 2), event.clientY - (rect.top + rect.height / 2));
          const influence = Math.max(0, 1 - distance / 150);
          if (!charSettersRef.current.has(character)) charSettersRef.current.set(character, { y: gsap.quickTo(character, "y", { duration: .22, ease: "power3.out" }), scale: gsap.quickTo(character, "scale", { duration: .22, ease: "power3.out" }) });
          const setters = charSettersRef.current.get(character);
          setters.y(-influence * 7);
          setters.scale(1 + influence * .055);
          character.style.setProperty("--char-glow", `${influence}`);
        });
        eyeSettersRef.current?.eyeX.forEach((setter, index) => setter(x * (index ? 5.6 : 5.1)));
        eyeSettersRef.current?.eyeY.forEach((setter, index) => setter(y * (index ? 3.8 : 4.2)));
      });
    };
    const onLeave = () => { resetCharacters(); eyeSettersRef.current?.eyeX.forEach((setter) => setter(0)); eyeSettersRef.current?.eyeY.forEach((setter) => setter(0)); };
    root.addEventListener("pointermove", onPointer);
    root.addEventListener("pointerleave", onLeave);
    return () => {
      root.removeEventListener("pointermove", onPointer);
      root.removeEventListener("pointerleave", onLeave);
      if (pointerFrameRef.current) cancelAnimationFrame(pointerFrameRef.current);
    };
  }, []);

  const selectScene = (index) => { if (index !== sceneRef.current && !busyRef.current) transitionTo(index); };
  const reactToWord = (word, element) => {
    if (!element || busyRef.current) return;
    gsap.fromTo(element, { "--word-pulse": 0, scale: 1 }, { "--word-pulse": 1, scale: 1.055, yoyo: true, repeat: 1, duration: .24, ease: "power2.out", clearProps: "scale" });
    if (owlRef.current) gsap.to(owlRef.current, { rotation: word.length % 2 ? -3 : 3, y: -5, duration: .2, yoyo: true, repeat: 1, ease: "power2.out", overwrite: "auto" });
  };
  const highlightMetric = (id, element) => {
    if (!element) return;
    setActiveMetric(id);
    gsap.fromTo(element, { "--metric-focus": 0 }, { "--metric-focus": 1, duration: .45, yoyo: true, repeat: 1, ease: "power2.out", clearProps: "--metric-focus" });
    element.dataset.focused = id;
  };
  const focusMetric = (id) => {
    setActiveMetric(id);
    const gaze = { functional: [-4, 3], performance: [0, 3], reliable: [4, 3] }[id] || [0, 0];
    eyeSettersRef.current?.eyeX.forEach((setter) => setter(gaze[0]));
    eyeSettersRef.current?.eyeY.forEach((setter) => setter(gaze[1]));
    if (owlFlightRef.current) gsap.to(owlFlightRef.current, { rotation: id ? (id === "reliable" ? 3 : -3) : 0, duration: .28, ease: "power2.out", overwrite: "auto" });
  };
  const selectHardware = (id) => {
    setSelected(id);
    if (!owlRef.current || busyRef.current) return;
    const gaze = { esp32: [0, 2], pir: [-4, 1], camera: [4, 1], buzzer: [4, 3] }[id] || [0, 0];
    eyeSettersRef.current?.eyeX.forEach((setter) => setter(gaze[0]));
    eyeSettersRef.current?.eyeY.forEach((setter) => setter(gaze[1]));
    gsap.to(owlRef.current, { rotation: id === "buzzer" ? 4 : -3, duration: .24, yoyo: true, repeat: 1, ease: "power2.out", overwrite: "auto" });
  };
  const activeScene = SCENES[scene];
  const accessPath = isAuthenticated ? "/dashboard" : "/login";
  const goHome = (event) => {
    if (sceneRef.current === 0) return;
    event.preventDefault();
    if (!busyRef.current) transitionTo(0);
  };

  return <main ref={rootRef} className={`cinematic-experience theme-${theme} scene-${activeScene.id} ${reducedMotion ? "reduced-motion" : ""}`}>
    <div className="cinematic-bg" aria-hidden="true"><div className="sky-light" />{particles.map((p, i) => <i className="cinematic-particle" key={i} style={p} />)}</div>
    <header className="cinematic-nav">
      <Logo onHome={goHome} />
      <nav aria-label="Escenas SIAAC">{SCENES.map((item, index) => <button type="button" key={item.id} className={index === scene ? "active" : ""} onClick={() => selectScene(index)}><b>{item.number}</b><span>{item.label}</span></button>)}</nav>
      <div className="cinematic-actions"><span className="cinematic-online"><i /> sistema online</span><button type="button" className="theme-control" onClick={toggleTheme} aria-label={`Cambiar a tema ${theme === "dark" ? "claro" : "oscuro"}`}>{theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}</button><Link className="nav-login" to={accessPath}>{isAuthenticated ? "Abrir panel" : "Iniciar sesión"} <ArrowRight size={14} /></Link></div>
    </header>
    <div className="cinematic-stage" ref={stageRef}>
      <div className="stage-counter"><b>{activeScene.number}</b><span>/ 05</span><i /></div>
       <div className="content-layer">{SCENES.map((item, index) => <SceneContent key={item.id} index={index} onSceneRequest={selectScene} onWordClick={reactToWord} onMetric={highlightMetric} />)}</div>
       <div className={`owl-layer ${activeMetric ? "has-quality-focus" : ""} ${owlTransitioning ? "is-transitioning" : ""}`}><div className="persistent-owl" ref={owlRef}><div className="owl-flight" ref={owlFlightRef}><button type="button" aria-label="Búho SIAAC, interactuar" onClick={() => gsap.fromTo(owlFlightRef.current, { y: 0 }, { y: -18, rotation: 5, yoyo: true, repeat: 3, duration: .18 })}><BuhoVigilante eyeX={0} eyeY={0} eyeXRight={0} eyeYRight={0} state={scene === 3 ? "alert" : scene === 2 ? "focus" : "curious"} /></button></div><span className="owl-caption"><i /> observando el entorno</span></div></div>
       <div className="landscape-layer"><FieldArtwork scene={scene} /></div>
        <div className="interactive-layer"><div className="stage-special" data-active-metric={activeMetric || ""} data-selected-device={selected}><HardwareStage selected={selected} onSelect={selectHardware} /><ResponseStage /><QualityStage onMetricFocus={focusMetric} /></div></div>
    </div>
    <div className="scene-controls"><button type="button" onClick={() => transitionTo(scene - 1)} disabled={scene === 0 || busyRef.current} aria-label="Escena anterior"><ArrowLeft size={17} /></button><span>rueda para transformar el escenario</span><button type="button" onClick={() => transitionTo(scene + 1)} disabled={scene === SCENES.length - 1 || busyRef.current} aria-label="Escena siguiente"><ArrowRight size={17} /></button></div>
    <div className="cinematic-hint"><ArrowDown size={15} /> {scene === 0 ? "gira la rueda para entrar al sistema" : "movimiento autónomo · transición completa"}</div>
    <footer className="cinematic-footer"><button type="button" onClick={() => selectScene(4)}>Calidad</button><button type="button" onClick={() => selectScene(0)}>Volver al inicio ↑</button><span>SIAAC / 2026 · {activeScene.label}</span></footer>
  </main>;
}
