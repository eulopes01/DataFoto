export type Theme = "dark" | "light";

export const THEMES: readonly Theme[] = ["dark", "light"];

/** Stored values come from outside, so only the two known names are accepted. */
export function parseTheme(value: unknown): Theme | null {
  return THEMES.find((theme) => theme === value) ?? null;
}

/** An explicit choice wins. Without one, the system preference decides, and dark is the fallback. */
export function resolveTheme(stored: Theme | null, systemPrefersLight: boolean): Theme {
  if (stored !== null) return stored;
  return systemPrefersLight ? "light" : "dark";
}

export function oppositeTheme(theme: Theme): Theme {
  return theme === "dark" ? "light" : "dark";
}
