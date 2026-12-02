import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Bell, LogOut, Moon, Sprout, Sun, UserCircle } from "lucide-react";
import api from "../../api/client";
import { endpoints } from "../../api/endpoints";
import { useAuthStore } from "../../store/authStore";
import notificationsService from "../../modules/notificaciones/services/notificationsService";
import { useTheme } from "../../hooks/useTheme";
import { useFeedback } from "../ui/Feedback";

export default function Topbar() {
  const { run } = useFeedback();
  const { user, logout } = useAuthStore();
  const { theme, toggleTheme } = useTheme();
  const [unread, setUnread] = useState(0);
  const [notifications, setNotifications] = useState([]);
  const [open, setOpen] = useState(false);
  const dropdownRef = useRef(null);

  const loadNotifications = () => {
    api
      .get(endpoints.notifications.list, { params: { page_size: 5 } })
      .then(({ data }) => {
        const items = Array.isArray(data) ? data : data.results || [];
        setNotifications(items.slice(0, 5));
      })
      .catch(() => setUnread(0));
    notificationsService.unreadCount().then(({ data }) => setUnread(data.unread)).catch(() => {});
  };

  useEffect(() => {
    loadNotifications();
    const close = (event) => {
      if (!dropdownRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    window.addEventListener("siaac-notifications-read", loadNotifications);
    return () => {
      document.removeEventListener("mousedown", close);
      window.removeEventListener("siaac-notifications-read", loadNotifications);
    };
  }, []);

  const markRead = async (notification) => {
    if (!notification.is_read) {
      if (await run(() => notificationsService.markRead(notification.id), "Notificación marcada como leída.")) loadNotifications();
    }
  };

  return (
    <header className="topbar">
      <Link to="/dashboard" className="field-brand">
        <span className="field-mark"><Sprout size={26} /></span>
        <span><strong>SIAAC</strong><small>Agricultura inteligente</small></span>
      </Link>
        <p className="topbar-subtitle">
          {new Date().toLocaleDateString("es-CO", {
            weekday: "long", day: "numeric", month: "long", year: "numeric",
          })}
        </p>

      <div className="topbar-actions">
        <button
          type="button"
          className="icon-button theme-app-toggle"
          onClick={toggleTheme}
          aria-label={`Cambiar a tema ${theme === "dark" ? "claro" : "oscuro"}`}
          title={`Tema ${theme === "dark" ? "claro" : "oscuro"}`}
        >
          {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
        </button>
        <div className="notification-dropdown" ref={dropdownRef}>
          <button type="button" className="icon-button" aria-label="Notificaciones" aria-expanded={open} onClick={() => { setOpen((value) => !value); if (!open) loadNotifications(); }}>
            <Bell size={20} />
            {unread > 0 && <span className="badge">{unread}</span>}
          </button>
          {open && (
            <div className="notification-menu">
              <header>
                <strong>Notificaciones</strong>
                {unread > 0 && <span>{unread} sin leer</span>}
              </header>
              {notifications.length === 0 ? (
                <p className="notification-menu-empty">No tienes notificaciones nuevas.</p>
              ) : notifications.map((notification) => (
                <button
                  type="button"
                  className={`notification-menu-item ${notification.is_read ? "read" : "unread"}`}
                  key={notification.id}
                  onClick={() => markRead(notification)}
                >
                  <span className="notification-menu-dot" />
                  <span>
                    <strong>{notification.title}</strong>
                    <small>{notification.message}</small>
                    <em>{new Date(notification.created_at).toLocaleString("es-CO")}</em>
                  </span>
                </button>
              ))}
              <Link to="/notifications" className="notification-menu-footer" onClick={() => setOpen(false)}>
                Ver todas las notificaciones
              </Link>
            </div>
          )}
        </div>
        <Link to="/profile" className="user-chip" aria-label="Mi perfil">
          <UserCircle size={22} />
          <span>
            <strong>{user?.full_name || user?.username || "Usuario"}</strong>
            <small>{user?.role || "VIEWER"}</small>
          </span>
        </Link>
        <button className="icon-button" onClick={logout} aria-label="Cerrar sesión">
          <LogOut size={20} />
        </button>
      </div>
    </header>
  );
}
