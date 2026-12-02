import { useState } from "react";
import Card from "../../../components/ui/Card";
import { useAuthStore } from "../../../store/authStore";
import authService from "../services/authService";
import { useOutletContext } from "react-router-dom";
import { useFeedback } from "../../../components/ui/Feedback";

export default function ProfilePage() {
  const { user, fetchMe } = useAuthStore();
  const { density, reducedMotion, changeDensity, changeMotion } = useOutletContext();
  const { run, notify } = useFeedback();
  const [form, setForm] = useState({
    first_name: user?.first_name || "",
    last_name: user?.last_name || "",
    email: user?.email || "",
    phone: user?.phone || "",
  });
  const [passwords, setPasswords] = useState({ current_password: "", new_password: "" });
  const [twoFactor, setTwoFactor] = useState(Boolean(user?.two_factor_enabled));

  const saveProfile = async (event) => {
    event.preventDefault();
    if (!await run(() => authService.updateProfile(form), "Perfil actualizado.")) return;
    await fetchMe();
  };

  const changePassword = async (event) => {
    event.preventDefault();
    if (await run(() => authService.changePassword(passwords), "Contraseña actualizada. Vuelve a iniciar sesión.")) {
      setPasswords({ current_password: "", new_password: "" });
    }
  };

  const toggleTwoFactor = async () => {
    const response = await run(() => authService.toggleTwoFactor(!twoFactor));
    if (response) {
      const { data } = response;
      setTwoFactor(data.two_factor_enabled);
      notify(data.two_factor_enabled ? "Autenticación de dos factores activada." : "Autenticación de dos factores desactivada.");
    }
  };

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>Mi perfil</h1>
          <p>Datos de la cuenta y seguridad de la sesión.</p>
        </div>
      </header>


      <div className="grid-2">
        <Card title="Apariencia" subtitle="Preferencias para este navegador">
          <div className="form-grid">
            <label>Espaciado del panel<select value={density} onChange={(e) => changeDensity(e.target.value)}><option value="comfortable">Cómodo</option><option value="compact">Compacto</option></select></label>
            <label className="motion-choice"><input type="checkbox" checked={reducedMotion} onChange={(e) => changeMotion(e.target.checked)} /> Reducir animaciones</label>
          </div>
        </Card>
        <Card title="Datos personales" subtitle={`Rol: ${user?.role || "—"}`}>
          <form className="form-grid" onSubmit={saveProfile}>
            <label>Nombre<input value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} /></label>
            <label>Apellido<input value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} /></label>
            <label>Correo<input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
            <label>Teléfono<input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
            <button className="btn btn-primary">Guardar cambios</button>
          </form>
        </Card>

        <Card title="Cambiar contraseña" subtitle="Se cerrarán las sesiones activas.">
          <form className="form-grid" onSubmit={changePassword}>
            <label>Contraseña actual<input type="password" required value={passwords.current_password} onChange={(e) => setPasswords({ ...passwords, current_password: e.target.value })} /></label>
            <label>Nueva contraseña<input type="password" required value={passwords.new_password} onChange={(e) => setPasswords({ ...passwords, new_password: e.target.value })} /></label>
            <button className="btn btn-secondary">Actualizar contraseña</button>
          </form>
        </Card>

        <Card title="Seguridad de acceso" subtitle="Protege la cuenta con un código adicional por correo.">
          <div className="security-toggle-row">
            <div>
              <strong>Autenticación de dos factores</strong>
              <p className="muted">Solicitar un código al iniciar sesión.</p>
            </div>
            <button type="button" className={`toggle-switch ${twoFactor ? "on" : ""}`} onClick={toggleTwoFactor} aria-pressed={twoFactor} aria-label="Autenticación de dos factores">
              <span />
            </button>
          </div>
        </Card>
      </div>
    </div>
  );
}
