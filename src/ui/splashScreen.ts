import { byId } from "./dom";

const MIN_VISIBLE_MS = 900;
const FADE_OUT_MS = 400;

/** Fades out the startup splash after a short minimum time, then removes it from the page. */
export function dismissSplash(startedAtMs: number): void {
  const splash = byId("splash");
  const remaining = Math.max(0, MIN_VISIBLE_MS - (Date.now() - startedAtMs));
  window.setTimeout(() => {
    splash.classList.add("splash-hidden");
    window.setTimeout(() => splash.remove(), FADE_OUT_MS);
  }, remaining);
}
