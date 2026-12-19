import { parseTheme, type Theme } from "../domain/theme";

const STORAGE_KEY = "datafoto-theme";

/** Storage can be blocked or empty, so failures mean "no saved choice" and never break the app. */
export function loadSavedTheme(): Theme | null {
  try {
    return parseTheme(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}

export function saveTheme(theme: Theme): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // The choice still applies until the app closes.
  }
}
