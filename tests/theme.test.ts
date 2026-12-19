import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { oppositeTheme, parseTheme, resolveTheme } from "../src/domain/theme";
import { loadSavedTheme, saveTheme } from "../src/infrastructure/themeStorage";
import { bindThemeSwitch } from "../src/ui/themeSwitch";

describe("theme rules", () => {
  it("accepts only the two known names", () => {
    expect(parseTheme("light")).toBe("light");
    expect(parseTheme("dark")).toBe("dark");
    for (const value of ["", "LIGHT", "<script>", null, undefined, 1, {}]) expect(parseTheme(value)).toBeNull();
  });

  it("lets a saved choice win over the system, and falls back to dark", () => {
    expect(resolveTheme("dark", true)).toBe("dark");
    expect(resolveTheme("light", false)).toBe("light");
    expect(resolveTheme(null, true)).toBe("light");
    expect(resolveTheme(null, false)).toBe("dark");
  });

  it("flips between the two themes", () => {
    expect(oppositeTheme("dark")).toBe("light");
    expect(oppositeTheme("light")).toBe("dark");
  });
});

describe("theme storage", () => {
  beforeEach(() => window.localStorage.clear());

  it("ignores a tampered stored value", () => {
    window.localStorage.setItem("datafoto-theme", "javascript:alert(1)");
    expect(loadSavedTheme()).toBeNull();
  });

  it("round-trips a saved theme", () => {
    saveTheme("light");
    expect(loadSavedTheme()).toBe("light");
  });
});

function stubSystemPreference(prefersLight: boolean): void {
  vi.stubGlobal("matchMedia", () => ({ matches: prefersLight }));
}

describe("theme switch", () => {
  afterEach(() => vi.unstubAllGlobals());

  beforeEach(() => {
    stubSystemPreference(false);
    window.localStorage.clear();
    delete document.documentElement.dataset["theme"];
    document.body.innerHTML = '<button id="btnTheme"></button>';
  });

  it("starts dark when nothing is saved and the system gives no preference", () => {
    bindThemeSwitch();
    expect(document.documentElement.dataset["theme"]).toBe("dark");
    expect(document.getElementById("btnTheme")?.getAttribute("aria-label")).toBe("Usar tema claro");
  });

  it("toggles on click, updates the label and remembers the choice", () => {
    bindThemeSwitch();
    document.getElementById("btnTheme")?.click();
    expect(document.documentElement.dataset["theme"]).toBe("light");
    expect(document.getElementById("btnTheme")?.getAttribute("aria-label")).toBe("Usar tema escuro");
    expect(loadSavedTheme()).toBe("light");
    document.getElementById("btnTheme")?.click();
    expect(document.documentElement.dataset["theme"]).toBe("dark");
  });

  it("applies the saved theme on start", () => {
    saveTheme("light");
    bindThemeSwitch();
    expect(document.documentElement.dataset["theme"]).toBe("light");
  });

  it("follows a light system when nothing is saved", () => {
    stubSystemPreference(true);
    bindThemeSwitch();
    expect(document.documentElement.dataset["theme"]).toBe("light");
    expect(loadSavedTheme()).toBeNull();
  });
});
