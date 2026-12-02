import { useId } from "react";
import { Radio } from "lucide-react";

export function LogoSiaac() {
  const gradient = useId();
  return (
    <div className="siaac-logo" aria-label="Logo SIAAC">
      <svg viewBox="0 0 64 64" role="img" aria-label="Brote SIAAC">
        <defs>
          <linearGradient id={gradient} x1="0" x2="1" y1="1" y2="0">
            <stop offset="0" stopColor="#62d795" /><stop offset="1" stopColor="#c2ed93" />
          </linearGradient>
        </defs>
        <path d="M31 52V29" fill="none" stroke="#e6f8d2" strokeLinecap="round" strokeWidth="3.5" />
        <path d="M31 37C18 37 12 29 13 18c11 0 18 7 18 19Z" fill={`url(#${gradient})`} />
        <path d="M31 29C31 17 40 10 53 11c0 11-8 18-22 18Z" fill="#8ae2a8" />
        <path d="M19 50c8 4 19 4 27 0" fill="none" opacity=".6" stroke="#b8e8b4" strokeLinecap="round" strokeWidth="2" />
        <circle cx="31" cy="53" r="3" fill="#f0c873" />
      </svg>
    </div>
  );
}

export function BuhoVigilante({ passwordFocused = false, usernameFocused = false, eyeX = 0, eyeY = 0, eyeXRight = eyeX, eyeYRight = eyeY, state = "idle" }) {
  const body = useId();
  const chest = useId();
  return (
    <div
      className={`mascot ${passwordFocused ? "mascot-password" : ""} ${usernameFocused ? "mascot-username" : ""} mascot-state-${state}`}
      style={{ "--eye-x": `${eyeX}px`, "--eye-y": `${eyeY}px`, "--head-tilt": `${Math.max(-4, Math.min(4, eyeX * .5))}deg` }}
      aria-hidden="true"
    >
      <div className="mascot-signal signal-one" /><div className="mascot-signal signal-two" />
      <svg viewBox="0 0 220 190" role="presentation">
        <defs>
          <linearGradient id={body} x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#536b80" /><stop offset="1" stopColor="#1d2d42" /></linearGradient>
          <linearGradient id={chest} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#f5e9d4" /><stop offset="1" stopColor="#cdb99c" /></linearGradient>
        </defs>
        <ellipse cx="110" cy="166" rx="64" ry="11" fill="#0a1727" opacity=".5" />
        <g className="mascot-body"><path d="M56 148c-9-29-6-74 18-101C87 27 101 22 110 22s23 5 36 25c24 27 27 72 18 101-13 21-95 21-108 0Z" fill={`url(#${body})`} /></g>
        <g className="mascot-head"><path d="M75 55 59 21l34 22M145 55l16-34-34 22" fill="#324960" />
          <path d="M68 55c-11 5-18 19-14 33 10 32 45 38 56 9 11 29 46 23 56-9 4-14-3-28-14-33-12-5-30 1-42 14-12-13-30-19-42-14Z" fill="#d6c5a9" />
          <g className="mascot-face"><circle cx="84" cy="79" r="20" fill="#f6f0e5" /><circle cx="136" cy="79" r="20" fill="#f6f0e5" />
            <circle cx="85" cy="80" r="9" fill="#112236" className="mascot-eye mascot-eye-left" style={{ transform: `translate(${eyeX}px, ${eyeY}px)` }} /><circle cx="135" cy="80" r="9" fill="#112236" className="mascot-eye mascot-eye-right" style={{ transform: `translate(${eyeXRight}px, ${eyeYRight}px)` }} />
            <circle cx="88" cy="76" r="3" fill="#fff" /><circle cx="138" cy="76" r="3" fill="#fff" />
            <path d="m101 91 9-9 9 9-9 13Z" fill="#e2a44e" />
          </g>
        </g>
        <g className="mascot-chest"><path d="M78 121c18-16 46-16 64 0v31H78Z" fill={`url(#${chest})`} /><path d="M89 122c7 9 14 13 21 15 7-2 14-6 21-15" fill="none" stroke="#b39a7b" strokeWidth="4" strokeLinecap="round" /></g>
        <g className="mascot-wings"><path d="M66 137 45 153l30-5M154 137l21 16-30-5" fill="#465e73" /></g>
        <circle cx="179" cy="43" r="5" fill="#8de3b0" className="mascot-status-light" />
      </svg>
      <span className="mascot-label"><Radio size={12} /> vigilancia activa</span>
    </div>
  );
}
