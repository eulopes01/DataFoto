import { DEFAULT_STAMP_SETTINGS, type ExportSettings, type StampSettings } from "./stampSettings";

/** The look of a stamp. Date, time and GPS are left out on purpose: they always come from each photo. */
export type PresetStyle = Omit<StampSettings, "date" | "time" | "lat" | "lon">;

export interface StylePreset {
  name: string;
  style: PresetStyle;
  export: ExportSettings;
}

export const MAX_PRESET_NAME_CHARS = 40;

export function presetStyleOf(settings: StampSettings): PresetStyle {
  const { date: _date, time: _time, lat: _lat, lon: _lon, ...style } = settings;
  return style;
}

export function createPreset(name: string, settings: StampSettings, exportSettings: ExportSettings): StylePreset {
  return { name: name.trim(), style: presetStyleOf(settings), export: { ...exportSettings } };
}

/** The stamp settings a preset describes. Photo data stays empty until a photo fills it in. */
export function settingsFromPreset(preset: StylePreset): StampSettings {
  return { ...DEFAULT_STAMP_SETTINGS, ...preset.style, date: "", time: "", lat: "", lon: "" };
}

/** Changes `target` in place, because the controls are bound to that object. Photo data is kept. */
export function applyPresetStyle(target: StampSettings, preset: StylePreset): void {
  Object.assign(target, preset.style);
}
