import { useCallback, useEffect, useState } from "react";

export const THEME_KEY = "siaac-login-theme";

export function useTheme() {
  const [theme, setThemeState] = useState(() => localStorage.getItem(THEME_KEY) || "dark");

  const setTheme = useCallback((nextTheme) => {
    const value = nextTheme === "light" ? "light" : "dark";
    localStorage.setItem(THEME_KEY, value);
    setThemeState(value);
    window.dispatchEvent(new CustomEvent("siaac-theme-change", { detail: value }));
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(theme === "dark" ? "light" : "dark");
  }, [setTheme, theme]);

  useEffect(() => {
    const syncTheme = (event) => {
      setThemeState(event.detail || localStorage.getItem(THEME_KEY) || "dark");
    };
    window.addEventListener("siaac-theme-change", syncTheme);
    return () => window.removeEventListener("siaac-theme-change", syncTheme);
  }, []);

  return { theme, setTheme, toggleTheme };
}
