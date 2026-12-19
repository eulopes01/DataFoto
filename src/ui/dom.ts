export function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (element === null) throw new Error(`missing-element:${id}`);
  return element as T;
}

export function queryAll<T extends HTMLElement = HTMLElement>(selector: string): T[] {
  return Array.from(document.querySelectorAll<T>(selector));
}

export function markActive(buttons: readonly HTMLElement[], active: HTMLElement): void {
  for (const button of buttons) button.classList.toggle("active", button === active);
}

/** Values read from the page are checked against the allowed list, never trusted as typed. */
export function pick<T extends string>(value: string | undefined, allowed: readonly T[], fallback: T): T {
  return allowed.find((candidate) => candidate === value) ?? fallback;
}
