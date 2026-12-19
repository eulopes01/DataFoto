import type { BackgroundStyle, FontKey, StampPosition, TextAlign } from "../domain/stampSettings";
import type { AppContext } from "./appContext";
import { bindChoice, bindRange, bindSegmented } from "./controlBinders";
import { byId, pick } from "./dom";

const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/;

function bindSelects(context: AppContext): void {
  const background = byId<HTMLSelectElement>("selectBgStyle");
  const font = byId<HTMLSelectElement>("selectFont");
  background.addEventListener("change", () => {
    context.settings.bgStyle = pick<BackgroundStyle>(background.value, ["shadow", "band", "card", "camera"], "shadow");
    context.onChange();
  });
  font.addEventListener("change", () => {
    context.settings.font = pick<FontKey>(font.value, ["sans", "mono", "classic"], "sans");
    context.onChange();
  });
}

function bindSliders(context: AppContext): void {
  const { settings } = context;
  const bind = (inputId: string, labelId: string, suffix: string, apply: (value: number) => void): void => {
    bindRange(byId<HTMLInputElement>(inputId), byId(labelId), (value) => `${value}${suffix}`, (value) => {
      apply(value);
      context.onChange();
    });
  };
  bind("rangeFontSize", "valFontSize", "%", (value) => (settings.fontSize = value));
  bind("rangeMargin", "valMargin", "%", (value) => (settings.margin = value));
  bind("rangeOpacity", "valOpacity", "%", (value) => (settings.opacity = value));
}

export function bindStyleTab(context: AppContext): void {
  const { settings } = context;
  bindChoice("#cornerGrid .corner-btn", "pos", (value) => {
    settings.position = pick<StampPosition>(value, ["tl", "tr", "bl", "br"], "bl");
    context.onChange();
  });
  bindSegmented("alignSeg", (value) => {
    settings.align = pick<TextAlign>(value, ["auto", "left", "center", "right"], "auto");
    context.onChange();
  });
  bindChoice("#colorSwatches .swatch", "color", (value) => {
    if (HEX_COLOR.test(value)) settings.color = value;
    context.onChange();
  });
  bindSelects(context);
  bindSliders(context);
}
