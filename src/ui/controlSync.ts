import type { ExportSettings, StampSettings } from "../domain/stampSettings";
import { byId, queryAll } from "./dom";

const TOGGLE_KEYS = ["showDate", "showWeekday", "showTime", "showCoords", "showLocation"] as const;

function activate(selector: string, dataKey: string, value: string): void {
  const buttons = queryAll<HTMLButtonElement>(selector);
  const match = buttons.find((button) => button.dataset[dataKey] === value);
  for (const button of buttons) button.classList.toggle("active", button === match);
}

function setRange(inputId: string, labelId: string, value: number, suffix: string): void {
  byId<HTMLInputElement>(inputId).value = String(value);
  byId(labelId).textContent = `${value}${suffix}`;
}

function syncDataControls(settings: StampSettings): void {
  for (const chip of queryAll<HTMLButtonElement>(".chip-toggle")) {
    const key = TOGGLE_KEYS.find((candidate) => candidate === chip.dataset["toggle"]);
    if (key !== undefined) chip.classList.toggle("active", settings[key]);
  }
  byId<HTMLSelectElement>("selectDateFormat").value = settings.dateFormat;
  byId<HTMLSelectElement>("selectTimeFormat").value = settings.timeFormat;
  activate("#coordFormatSeg .seg-btn", "value", settings.coordFormat);
}

function syncStyleControls(settings: StampSettings): void {
  activate("#cornerGrid .corner-btn", "pos", settings.position);
  activate("#alignSeg .seg-btn", "value", settings.align);
  activate("#colorSwatches .swatch", "color", settings.color);
  byId<HTMLSelectElement>("selectBgStyle").value = settings.bgStyle;
  byId<HTMLSelectElement>("selectFont").value = settings.font;
  setRange("rangeFontSize", "valFontSize", settings.fontSize, "%");
  setRange("rangeMargin", "valMargin", settings.margin, "%");
  setRange("rangeOpacity", "valOpacity", settings.opacity, "%");
}

function syncExportControls(exportSettings: ExportSettings): void {
  activate("#exportFormatSeg .seg-btn", "value", exportSettings.mime);
  byId<HTMLInputElement>("checkEmbedEditData").checked = exportSettings.embedEditData;
  byId("jpegQualityRow").classList.toggle("hidden", exportSettings.mime !== "image/jpeg");
}

/** Makes every button, menu and slider show the current settings, for when they were replaced as a whole (a reopened stamp). */
export function syncAllControls(settings: StampSettings, exportSettings: ExportSettings): void {
  syncDataControls(settings);
  syncStyleControls(settings);
  syncExportControls(exportSettings);
}

