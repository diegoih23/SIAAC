import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import happyOwl from "../../../assets/buho.svg";
import { ArrowLeft, Eye, EyeOff, LockKeyhole, Moon, Radio, ShieldCheck, Sprout, Sun } from "lucide-react";
import { useAuthStore } from "../../../store/authStore";
import authService from "../services/authService";
import { useTheme } from "../../../hooks/useTheme";
import { FeedbackMessage, FeedbackProvider } from "../../../components/ui/Feedback";
import { requestMessage } from "../../../utils/requestMessage";
import { LogoSiaac, BuhoVigilante } from "../../../components/ui/BrandArtwork";

const PENDING_EMAIL_VERIFICATION_KEY = "siaac-pending-email-verification";

function GoogleLoginButton({ onCredential }) {
  const buttonRef = useRef(null);
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

  useEffect(() => {
    if (!clientId) return undefined;
    const render = () => {
      if (!window.google?.accounts?.id || !buttonRef.current) return;
      window.google.accounts.id.initialize({ client_id: clientId, callback: (response) => onCredential(response.credential) });
      buttonRef.current.innerHTML = "";
      window.google.accounts.id.renderButton(buttonRef.current, { theme: "outline", size: "large", width: 320, text: "continue_with", shape: "rectangular" });
    };
    if (window.google?.accounts?.id) {
      render();
      return undefined;
    }
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = render;
    document.head.appendChild(script);
    return () => { script.onload = null; };
  }, [clientId, onCredential]);

  if (!clientId) return null;
  return <div className="google-login"><div ref={buttonRef} /></div>;
}

function SegundoFactor({ challenge, onBack }) {
  const { completeTwoFactor, loading, error } = useAuthStore();
  const [code, setCode] = useState(["", "", "", "", "", ""]);
  const [verificationSeconds, setVerificationSeconds] = useState(challenge.expiresIn || 120);
  const refs = useRef([]);

  useEffect(() => {
    if (verificationSeconds <= 0) return undefined;
    const timer = window.setInterval(() => setVerificationSeconds((value) => value - 1), 1000);
    return () => window.clearInterval(timer);
  }, [verificationSeconds]);

  const updateDigit = (index, value) => {
    const next = [...code];
    next[index] = value.replace(/\D/g, "").slice(-1);
    setCode(next);
    if (next[index] && index < 5) refs.current[index + 1]?.focus();
  };

  const submit = async (event) => {
    event.preventDefault();
    await completeTwoFactor(challenge.challengeId, code.join(""));
  };

  return (
    <div className="recovery-content two-factor-content">
      <button type="button" className="recovery-back" onClick={onBack}>← Usar otra cuenta</button>
      <span className="recovery-icon"><ShieldCheck size={21} /></span>
      <span className="auth-card-kicker">Segundo factor activo</span>
      <h2>Confirma tu identidad</h2>
      <p className="muted">Enviamos un código de 6 dígitos al correo asociado a tu cuenta.</p>
      <div className="recovery-progress"><i className="active" /><i className="active" /><i /></div>
      <form className="form-grid recovery-form" onSubmit={submit}>
        <p className={`verification-countdown ${verificationSeconds <= 0 ? "is-expired" : ""}`} role="timer">
          {verificationSeconds > 0
            ? `El código vence en ${Math.floor(verificationSeconds / 60)}:${String(verificationSeconds % 60).padStart(2, "0")}`
            : "El código expiró. Solicita un nuevo acceso."}
        </p>
        <div className="otp-inputs" aria-label="Código de doble factor">
          {code.map((digit, index) => <input key={index} ref={(element) => { refs.current[index] = element; }} autoFocus={index === 0} inputMode="numeric" maxLength={1} value={digit} onChange={(event) => updateDigit(index, event.target.value)} aria-label={`Dígito ${index + 1}`} />)}
        </div>
        <FeedbackMessage text={error} />
        <button className="btn btn-primary auth-submit" disabled={loading || verificationSeconds <= 0 || code.join("").length !== 6}>{loading ? "Verificando…" : "Confirmar acceso"}<span>→</span></button>
      </form>
      <p className="auth-foot">El código tiene una vigencia de 2 minutos.</p>
    </div>
  );
}

function RegistroUsuario({ onBack, onRegistered }) {
  const [form, setForm] = useState({ first_name: "", last_name: "", email: "", phone: "", username: "", password: "", password_confirm: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const update = (field, value) => setForm((current) => ({ ...current, [field]: value }));
  const submit = async (event) => {
    event.preventDefault();
    setLoading(true); setError("");
    try {
      const { data } = await authService.register(form);
      onRegistered(data.username, form.email);
    } catch (requestError) {
      setError(requestMessage(requestError, "No se pudo crear la cuenta."));
    } finally { setLoading(false); }
  };

  return (
    <div className="recovery-content registration-content">
      <button type="button" className="recovery-back" onClick={onBack}>← Volver al inicio de sesión</button>
      <span className="recovery-icon"><Sprout size={21} /></span>
      <span className="auth-card-kicker">Nueva cuenta</span>
      <h2>Únete a SIAAC</h2>
      <p className="muted">Registra tus datos para acceder al monitoreo de cultivos.</p>
      <form className="form-grid recovery-form registration-form" onSubmit={submit}>
        <div className="registration-fields">
          <label className="auth-field"><span>Nombre</span><input required maxLength={60} value={form.first_name} onChange={(event) => update("first_name", event.target.value)} placeholder="Tu nombre" /></label>
          <label className="auth-field"><span>Apellido</span><input required maxLength={80} value={form.last_name} onChange={(event) => update("last_name", event.target.value)} placeholder="Tu apellido" /></label>
        </div>
        <label className="auth-field"><span>Correo electrónico</span><input required type="email" maxLength={254} value={form.email} onChange={(event) => update("email", event.target.value)} placeholder="tu.correo@ejemplo.com" /></label>
        <div className="registration-fields">
          <label className="auth-field"><span>Celular <small>(opcional)</small></span><input type="tel" maxLength={20} value={form.phone} onChange={(event) => update("phone", event.target.value)} placeholder="+57 300 000 0000" /></label>
          <label className="auth-field"><span>Usuario <small>(opcional)</small></span><input maxLength={30} pattern="[A-Za-z0-9._-]{3,30}" value={form.username} onChange={(event) => update("username", event.target.value)} placeholder="Se genera automáticamente" /></label>
        </div>
        <p className="muted">Si no indicas un usuario, generaremos uno y te lo enviaremos al correo.</p>
        <div className="registration-fields">
          <label className="auth-field"><span>Contraseña</span><input required type="password" minLength={8} maxLength={128} value={form.password} onChange={(event) => update("password", event.target.value)} placeholder="Mínimo 8 caracteres" /></label>
          <label className="auth-field"><span>Confirmar contraseña</span><input required type="password" minLength={8} maxLength={128} value={form.password_confirm} onChange={(event) => update("password_confirm", event.target.value)} placeholder="Repite la contraseña" /></label>
        </div>
        <FeedbackMessage text={error} />
        <button className="btn btn-primary auth-submit" disabled={loading}>{loading ? "Creando cuenta…" : "Crear cuenta"}<span>→</span></button>
      </form>
      <p className="auth-foot">Tus datos se usarán exclusivamente para gestionar el acceso.</p>
    </div>
  );
}

function VerificacionCorreo({ email, username, onBack, onVerified }) {
  const [code, setCode] = useState(["", "", "", "", "", ""]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("Revisa tu bandeja de entrada para encontrar el código.");
  const [resendSeconds, setResendSeconds] = useState(0);
  const [verificationSeconds, setVerificationSeconds] = useState(120);
  const refs = useRef([]);

  useEffect(() => {
    if (resendSeconds <= 0) return undefined;
    const timer = window.setInterval(() => setResendSeconds((value) => value - 1), 1000);
    return () => window.clearInterval(timer);
  }, [resendSeconds]);

  useEffect(() => {
    if (verificationSeconds <= 0) return undefined;
    const timer = window.setInterval(() => setVerificationSeconds((value) => value - 1), 1000);
    return () => window.clearInterval(timer);
  }, [verificationSeconds]);

  const updateDigit = (index, value) => {
    const digits = value.replace(/\D/g, "").slice(0, 6);
    const next = [...code];
    if (digits.length > 1) {
      digits.split("").forEach((digit, offset) => {
        if (index + offset < 6) next[index + offset] = digit;
      });
    } else {
      next[index] = digits;
    }
    setCode(next); setError("");
    const nextIndex = Math.min(index + Math.max(digits.length, 1), 5);
    if (digits && nextIndex < 6) refs.current[nextIndex]?.focus();
  };

  const handleCodeKey = (index, event) => {
    if (event.key === "Backspace" && !code[index] && index > 0) {
      refs.current[index - 1]?.focus();
    }
  };
  const submit = async (event) => {
    event.preventDefault(); setLoading(true); setError("");
    try { await authService.verifyEmail({ email, code: code.join("") }); onVerified(username); }
    catch (requestError) { setError(requestMessage(requestError, "El código no es válido. Revisa los dígitos y vuelve a intentarlo.")); }
    finally { setLoading(false); }
  };
  const resend = async () => {
    if (resendSeconds > 0) return;
    setLoading(true); setError("");
    try {
      await authService.resendEmailVerification(email);
      setMessage("Enviamos un nuevo código. Revisa tu correo.");
      setResendSeconds(60);
      setVerificationSeconds(120);
      setCode(["", "", "", "", "", ""]);
      refs.current[0]?.focus();
    } catch (requestError) {
      const data = requestError.response?.data;
      setError(requestMessage(requestError, "No se pudo reenviar el código."));
      if (data?.retry_after) setResendSeconds(data.retry_after);
    }
    finally { setLoading(false); }
  };
  return (
    <div className="recovery-content email-verification-content">
      <button type="button" className="recovery-back" onClick={onBack}>← Volver al registro</button>
      <span className="recovery-icon"><ShieldCheck size={21} /></span>
      <span className="auth-card-kicker">Verificación requerida</span>
      <h2>Confirma tu correo</h2>
      <p className="muted">Enviamos un código de 6 dígitos a <strong>{email}</strong>.</p>
      <div className="recovery-progress"><i className="active" /><i className="active" /><i /></div>
      <form className="form-grid recovery-form" onSubmit={submit}>
        <p className={`verification-countdown registration-countdown ${verificationSeconds <= 0 ? "is-expired" : ""}`} role="timer">
          {verificationSeconds > 0
            ? `El código vence en ${Math.floor(verificationSeconds / 60)}:${String(verificationSeconds % 60).padStart(2, "0")}`
            : "El código expiró. Solicita uno nuevo."}
        </p>
        <div className="otp-inputs" aria-label="Código de verificación de correo">
      {code.map((digit, index) => <input key={index} ref={(element) => { refs.current[index] = element; }} autoFocus={index === 0} inputMode="numeric" maxLength={6} value={digit} onChange={(event) => updateDigit(index, event.target.value)} onKeyDown={(event) => handleCodeKey(index, event)} aria-label={`Dígito ${index + 1}`} />)}
        </div>
        <FeedbackMessage text={error || message} kind={error ? "error" : "info"} />
        <button className="btn btn-primary auth-submit" disabled={loading || verificationSeconds <= 0 || code.join("").length !== 6}>{loading ? "Verificando…" : "Verificar correo"}<span>→</span></button>
        <p className="resend-code">¿No recibiste el código? <button type="button" onClick={resend} disabled={loading || resendSeconds > 0}>{resendSeconds > 0 ? `Reenviar en ${resendSeconds}s` : "Reenviar código"}</button></p>
      </form>
      <p className="auth-foot">El código tiene una vigencia de 2 minutos.</p>
    </div>
  );
}

function RecuperacionPassword({ onBack, onRegister }) {
  const [step, setStep] = useState("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState(["", "", "", "", "", ""]);
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [canRegister, setCanRegister] = useState(false);
  const codeRefs = useRef([]);

  useEffect(() => {
    if (seconds <= 0) return undefined;
    const timer = window.setInterval(() => setSeconds((value) => value - 1), 1000);
    return () => window.clearInterval(timer);
  }, [seconds]);

  const requestCode = async (event) => {
    event.preventDefault();
    setLoading(true); setError(""); setCanRegister(false);
    try {
      await authService.requestPasswordReset(email);
      setStep("code"); setSeconds(60);
      setMessage("Revisa tu correo. El código tiene una vigencia de 10 minutos.");
    } catch (requestError) {
      setError(requestMessage(requestError, "No se pudo enviar el código. Comprueba el correo introducido."));
      setCanRegister(requestError.response?.status === 404);
    }
    finally { setLoading(false); }
  };

  const updateCode = (index, value) => {
    const digit = value.replace(/\D/g, "").slice(-1);
    const next = [...code]; next[index] = digit; setCode(next); setError("");
    if (digit && index < 5) codeRefs.current[index + 1]?.focus();
  };

  const handleCodeKey = (index, event) => {
    if (event.key === "Backspace" && !code[index] && index > 0) codeRefs.current[index - 1]?.focus();
    if (event.key === "ArrowLeft" && index > 0) codeRefs.current[index - 1]?.focus();
    if (event.key === "ArrowRight" && index < 5) codeRefs.current[index + 1]?.focus();
  };

  const verifyCode = async (event) => {
    event.preventDefault();
    setLoading(true); setError("");
    try {
      await authService.verifyPasswordReset({ email, code: code.join("") });
      setStep("password"); setMessage("Código correcto. Define tu nueva contraseña.");
    } catch (requestError) { setError(requestMessage(requestError, "No se pudo verificar el código.")); }
    finally { setLoading(false); }
  };

  const confirmPassword = async (event) => {
    event.preventDefault();
    setLoading(true); setError("");
    try {
      await authService.confirmPasswordReset({ email, code: code.join(""), new_password: password, new_password_confirm: passwordConfirm });
      setStep("success"); setMessage("Tu contraseña fue actualizada correctamente.");
    } catch (requestError) { setError(requestMessage(requestError)); }
    finally { setLoading(false); }
  };

  const resendCode = async () => {
    if (seconds > 0) return;
    setLoading(true); setError("");
    try { await authService.requestPasswordReset(email); setSeconds(60); setMessage("Enviamos un nuevo código a tu correo."); }
    catch (requestError) { setError(requestMessage(requestError)); }
    finally { setLoading(false); }
  };

  if (step === "success") return (
    <div className="recovery-content recovery-success">
      <span className="recovery-success-icon"><ShieldCheck size={28} /></span>
      <span className="auth-card-kicker">Todo listo</span>
      <h2>Contraseña actualizada</h2>
      <p className="muted">Ya puedes volver a entrar al centro de control de tus cultivos.</p>
      <button className="btn btn-primary auth-submit" onClick={onBack}>Volver al inicio <span>→</span></button>
    </div>
  );

  return (
    <div className="recovery-content">
      <button type="button" className="recovery-back" onClick={onBack}>← Volver al inicio</button>
      <span className="recovery-icon"><LockKeyhole size={21} /></span>
      <span className="auth-card-kicker">Recuperación segura</span>
      <h2>{step === "email" ? "Recupera tu acceso" : step === "code" ? "Verifica tu identidad" : "Crea una nueva clave"}</h2>
      <p className="muted">
        {step === "email" && "Te enviaremos un código de 6 dígitos a tu correo registrado."}
        {step === "code" && <>Ingresa el código enviado a <strong>{email}</strong>.</>}
        {step === "password" && "Usa una contraseña segura para proteger tu cuenta."}
      </p>
      <div className="recovery-progress"><i className={step !== "email" ? "active" : ""} /><i className={step === "password" ? "active" : ""} /><i className={step === "success" ? "active" : ""} /></div>

      {step === "email" && <form className="form-grid recovery-form" onSubmit={requestCode}>
        <label className="auth-field"><span>Correo electrónico</span><input type="email" required autoFocus value={email} onChange={(event) => setEmail(event.target.value)} placeholder="tu.correo@ejemplo.com" /></label>
        <button className="btn btn-primary auth-submit" disabled={loading}>{loading ? "Enviando código…" : "Enviar código"}<span>→</span></button>
      </form>}

      {step === "code" && <form className="form-grid recovery-form" onSubmit={verifyCode}>
        <div className="otp-inputs" aria-label="Código de verificación">
          {code.map((digit, index) => <input key={index} ref={(element) => { codeRefs.current[index] = element; }} inputMode="numeric" maxLength={1} value={digit} onChange={(event) => updateCode(index, event.target.value)} onKeyDown={(event) => handleCodeKey(index, event)} autoFocus={index === 0} aria-label={`Dígito ${index + 1}`} />)}
        </div>
        <button className="btn btn-primary auth-submit" disabled={loading || code.join("").length !== 6}>{loading ? "Verificando…" : "Verificar código"}<span>→</span></button>
        <p className="resend-code">¿No recibiste el código? <button type="button" onClick={resendCode} disabled={seconds > 0 || loading}>{seconds > 0 ? `Reenviar en ${seconds}s` : "Reenviar código"}</button></p>
      </form>}

      {step === "password" && <form className="form-grid recovery-form" onSubmit={confirmPassword}>
        <label className="auth-field"><span>Nueva contraseña</span><input type="password" required minLength={8} autoFocus value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Mínimo 8 caracteres" /></label>
        <label className="auth-field"><span>Confirmar contraseña</span><input type="password" required minLength={8} value={passwordConfirm} onChange={(event) => setPasswordConfirm(event.target.value)} placeholder="Repite tu contraseña" /></label>
        <button className="btn btn-primary auth-submit" disabled={loading}>{loading ? "Actualizando…" : "Guardar contraseña"}<span>→</span></button>
      </form>}
      <FeedbackMessage text={error || message} kind={error ? "error" : step === "password" ? "success" : "info"} />
      {step === "email" && canRegister && <button type="button" className="register-link recovery-register-link" onClick={onRegister}>¿Aún no tienes una cuenta? <strong>Regístrate aquí</strong></button>}
    </div>
  );
}

function LoginWelcome({ theme }) {
  const navigate = useNavigate();
  useEffect(() => {
    const timer = window.setTimeout(() => navigate("/dashboard", { replace: true }), 2800);
    return () => window.clearTimeout(timer);
  }, [navigate]);

  return (
    <main className={`login-welcome app-theme-${theme}`} data-reduce-motion={localStorage.getItem("siaac-motion") === "reduce"}>
      <div className="welcome-emblem" aria-hidden="true"><img src={happyOwl} alt="" /></div>
      <div role="status">
        <p className="welcome-success">✓ Inicio de sesión correcto</p>
        <h1>¡Bienvenido a SIAAC!</h1>
      </div>
      <button type="button" className="btn btn-primary" onClick={() => navigate("/dashboard", { replace: true })}>Ir al tablero →</button>
    </main>
  );
}

export default function LoginPage() {
  const { login, googleLogin, loading, error, isAuthenticated } = useAuthStore();
  const [form, setForm] = useState({ username: "", password: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [focusedField, setFocusedField] = useState("");
  const { theme, toggleTheme } = useTheme();
  const [showRecovery, setShowRecovery] = useState(false);
  const [showRegister, setShowRegister] = useState(() => new URLSearchParams(window.location.search).get("mode") === "register");
  const [registrationMessage, setRegistrationMessage] = useState("");
  const [emailVerification, setEmailVerification] = useState(() => {
    try {
      const pending = localStorage.getItem(PENDING_EMAIL_VERIFICATION_KEY);
      return pending ? JSON.parse(pending) : null;
    } catch {
      return null;
    }
  });
  const [twoFactorChallenge, setTwoFactorChallenge] = useState(null);
  const alreadySignedIn = useRef(isAuthenticated);

  if (isAuthenticated) return alreadySignedIn.current ? <Navigate to="/dashboard" replace /> : <LoginWelcome theme={theme} />;

  const handleSubmit = async (event) => {
    event.preventDefault();
    const result = await login(form.username, form.password, remember);
    if (result?.requiresTwoFactor) setTwoFactorChallenge(result);
  };

  return (
    <div className={`auth-screen theme-${theme}`}>
      <section className="auth-visual">
        <div className="visual-orbit orbit-large" />
        <div className="visual-orbit orbit-small" />
        <div className="auth-visual-header">
          <Link to="/" className="auth-home" aria-label="Volver a la página de inicio" title="Volver al inicio">
            <LogoSiaac />
          </Link>
          <button type="button" className="theme-toggle visual-theme-toggle" onClick={toggleTheme} aria-label={`Cambiar a tema ${theme === "dark" ? "claro" : "oscuro"}`}>
            {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
          </button>
        </div>
        <div className="auth-visual-copy">
          <span className="eyebrow"><ShieldCheck size={14} /> plataforma protegida</span>
          <h1 className="siaac-name" aria-label="SIAAC">
            {["S", "I", "A", "A", "C"].map((letter, index) => <span key={`${letter}-${index}`}>{letter}</span>)}
          </h1>
          <p className="siaac-tagline">Sistema Inteligente de Agricultura Asistida por Computadora</p>
          <h2>Cuida lo que<br /><em>cultivas</em></h2>
          <p>Inteligencia artificial para detectar animales y proteger cada zona de tu cultivo.</p>
          <div className="visual-features">
            <span><Sprout size={15} /> cultivos vigilados</span>
            <span><Radio size={15} /> monitoreo en vivo</span>
          </div>
        </div>
        <div className="auth-visual-bottom">
          <span className="status-led" /> sistema SIAAC operativo
        </div>
      </section>

      <FeedbackProvider>
      <section className="auth-panel">
        <Link to="/" className="auth-return-home">
          <ArrowLeft size={16} aria-hidden="true" />
          Volver a la página principal
        </Link>
        <div className="auth-card">
          <div className="mobile-auth-brand">
            <Link to="/" className="auth-home" aria-label="Volver a la página de inicio" title="Volver al inicio">
              <LogoSiaac />
            </Link>
            <div><strong>SIAAC</strong><small>vigilancia inteligente</small></div>
          </div>
                  <button type="button" className="theme-toggle card-theme-toggle" onClick={toggleTheme} aria-label={`Cambiar a tema ${theme === "dark" ? "claro" : "oscuro"}`}>
            {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          <BuhoVigilante passwordFocused={focusedField === "password"} usernameFocused={focusedField === "username"} />
           {twoFactorChallenge ? <SegundoFactor challenge={twoFactorChallenge} onBack={() => setTwoFactorChallenge(null)} /> : emailVerification ? <VerificacionCorreo email={emailVerification.email} username={emailVerification.username} onBack={() => { localStorage.removeItem(PENDING_EMAIL_VERIFICATION_KEY); setEmailVerification(null); }} onVerified={(username) => { localStorage.removeItem(PENDING_EMAIL_VERIFICATION_KEY); setEmailVerification(null); setRegistrationMessage("Correo verificado. Ya puedes iniciar sesión."); setForm((current) => ({ ...current, username, password: "" })); }} /> : showRecovery ? <RecuperacionPassword onBack={() => setShowRecovery(false)} onRegister={() => { setShowRecovery(false); setShowRegister(true); }} /> : showRegister ? <RegistroUsuario onBack={() => setShowRegister(false)} onRegistered={(username, email) => { const pending = { username, email }; localStorage.setItem(PENDING_EMAIL_VERIFICATION_KEY, JSON.stringify(pending)); setShowRegister(false); setEmailVerification(pending); }} /> : <>
          <div className="auth-card-heading">
            <span className="auth-card-kicker">Bienvenido a SIAAC</span>
            <h2>Inicia tu vigilancia</h2>
            <p className="muted">Accede al centro de control de tus cultivos.</p>
          </div>

          <form onSubmit={handleSubmit} className="form-grid">
            <label className={`auth-field ${focusedField === "username" ? "is-focused" : ""}`}>
                <span>Usuario o correo electrónico</span>
              <input
                autoFocus
                required
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
                onFocus={() => setFocusedField("username")}
                onBlur={() => setFocusedField("")}
                placeholder="tu.usuario o tu.correo@ejemplo.com"
              />
            </label>
            <label className={`auth-field ${focusedField === "password" ? "is-focused" : ""}`}>
              <span>Contraseña</span>
              <div className="password-input-wrap">
              <input
                required
                type={showPassword ? "text" : "password"}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                onFocus={() => setFocusedField("password")}
                onBlur={() => setFocusedField("")}
                placeholder="••••••••"
              />
                <button type="button" className="password-toggle" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}>
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </label>
            <div className="auth-options">
              <label className="remember-option"><input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} /><span>Recordarme</span></label>
              <button type="button" className="forgot-button" onClick={() => setShowRecovery(true)}>¿Olvidaste tu contraseña?</button>
            </div>
            <FeedbackMessage text={error || registrationMessage} kind={error ? "error" : "success"} />
            <button className="btn btn-primary auth-submit" disabled={loading}>
              {loading ? "Validando acceso…" : "Entrar al sistema"}
              {!loading && <span>→</span>}
            </button>
           </form>

           <div className="auth-divider"><span>o continúa con</span></div>
          <GoogleLoginButton onCredential={(credential) => googleLogin(credential, remember)} />
           <p className="auth-foot">Acceso exclusivo para usuarios autorizados</p>
          <button type="button" className="register-link" onClick={() => { setRegistrationMessage(""); setShowRegister(true); }}>¿Aún no tienes una cuenta? <strong>Regístrate</strong></button>
          </>}
        </div>
      </section>
      </FeedbackProvider>
    </div>
  );
}
