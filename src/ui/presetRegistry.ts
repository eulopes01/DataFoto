import type { StylePreset } from "../domain/stylePreset";

/** The saved styles, shared by the Style tab and the Quick tab so both menus always agree. */
export class PresetRegistry {
  private current: StylePreset[] = [];
  private readonly listeners: Array<() => void> = [];

  get presets(): readonly StylePreset[] {
    return this.current;
  }

  find(name: string): StylePreset | undefined {
    return this.current.find((preset) => preset.name === name);
  }

  replaceAll(presets: StylePreset[]): void {
    this.current = presets;
    for (const listener of this.listeners) listener();
  }

  onChange(listener: () => void): void {
    this.listeners.push(listener);
  }
}
