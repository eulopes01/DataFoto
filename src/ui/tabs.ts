import { byId, queryAll } from "./dom";

export function bindTabs(): void {
  const buttons = queryAll<HTMLButtonElement>(".tab-btn");
  const panels = queryAll(".tab-panel");
  for (const button of buttons) {
    button.addEventListener("click", () => {
      for (const other of buttons) {
        other.classList.toggle("active", other === button);
        other.setAttribute("aria-selected", String(other === button));
      }
      const target = byId(`tab-${button.dataset["tab"] ?? ""}`);
      for (const panel of panels) panel.classList.toggle("active", panel === target);
    });
  }
}
