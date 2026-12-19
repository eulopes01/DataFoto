import { oppositeTheme, resolveTheme, type Theme } from "../domain/theme";
import { loadSavedTheme, saveTheme } from "../infrastructure/themeStorage";
import { byId } from "./dom";

const LIGHT_QUERY = "(prefers-color-scheme: light)";

function systemPrefersLight(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia(LIGHT_QUERY).matches;
}

function currentTheme(): Theme {
  return document.documentElement.dataset["theme"] === "light" ? "light" : "dark";
}

function applyTheme(theme: Theme): void {
  document.documentElement.dataset["theme"] = theme;
  const button = byId("btnTheme");
  const label = theme === "dark" ? "Usar tema claro" : "Usar tema escuro";
  button.setAttribute("aria-label", label);
  button.title = label;
}

/** Applies the saved (or system) theme and wires the header button. The choice is saved only when the user makes it. */
export function bindThemeSwitch(): void {
  applyTheme(resolveTheme(loadSavedTheme(), systemPrefersLight()));
  byId("btnTheme").addEventListener("click", () => {
    const next = oppositeTheme(currentTheme());
    applyTheme(next);
    saveTheme(next);
  });
}
