import { markActive, queryAll } from "./dom";

export function bindSegmented(containerId: string, onSelect: (value: string) => void): void {
  const buttons = queryAll<HTMLButtonElement>(`#${containerId} .seg-btn`);
  for (const button of buttons) {
    button.addEventListener("click", () => {
      markActive(buttons, button);
      onSelect(button.dataset["value"] ?? "");
    });
  }
}

export function bindChoice(selector: string, dataKey: string, onSelect: (value: string) => void): void {
  const buttons = queryAll<HTMLButtonElement>(selector);
  for (const button of buttons) {
    button.addEventListener("click", () => {
      markActive(buttons, button);
      onSelect(button.dataset[dataKey] ?? "");
    });
  }
}

export function bindRange(input: HTMLInputElement, label: HTMLElement, format: (value: number) => string, onInput: (value: number) => void): void {
  input.addEventListener("input", () => {
    const value = Number(input.value);
    label.textContent = format(value);
    onInput(value);
  });
}
