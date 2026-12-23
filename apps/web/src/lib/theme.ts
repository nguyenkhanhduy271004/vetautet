export type Theme = "light" | "dark";

const STORAGE_KEY = "vetautet.theme";

export function getStoredTheme(): Theme {
  if (typeof window === "undefined") return "light";
  const stored = window.localStorage.getItem(STORAGE_KEY);
  return stored === "dark" ? "dark" : "light";
}

export function applyTheme(theme: Theme) {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute("data-theme", theme);
  window.localStorage.setItem(STORAGE_KEY, theme);
}

// Inlined into <head> so the theme is set before first paint - otherwise the page would flash
// light-then-dark (or vice versa) on every load for anyone who picked dark mode.
export const THEME_INIT_SCRIPT = `
(function() {
  try {
    var theme = localStorage.getItem("${STORAGE_KEY}") === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", theme);
  } catch (e) {}
})();
`;
