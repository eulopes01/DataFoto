import type { FontKey, StampSettings } from "./stampSettings";

export type TextMeasurer = (text: string, fontCss: string) => number;
type Alignment = "left" | "center" | "right";

export interface StampLine {
  text: string;
  fontCss: string;
  y: number;
}

export interface StampGeometry {
  baseSize: number;
  marginPx: number;
  boxX: number;
  boxY: number;
  boxWidth: number;
  boxHeight: number;
  isBottom: boolean;
  alignment: Alignment;
  anchorX: number;
  bandY: number;
  bandHeight: number;
  lines: StampLine[];
}

const FONT_FAMILIES: Record<FontKey, string> = {
  sans: '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  mono: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  classic: '"Courier New", Courier, ui-monospace, monospace',
};

export function fontFamilyFor(font: FontKey): string {
  return FONT_FAMILIES[font];
}

function lineFont(index: number, baseSize: number, family: string): string {
  const [weight, size] = index === 0 ? ["600", baseSize] : ["500", baseSize * 0.88];
  return `${weight} ${size}px ${family}`;
}

function widestLine(lines: string[], baseSize: number, family: string, measure: TextMeasurer): number {
  return Math.max(...lines.map((text, index) => measure(text, lineFont(index, baseSize, family))));
}

/** Sizes are proportional to the shorter side, so a 1280 px photo and a 4K photo look the same. */
function scaledBaseSize(width: number, height: number, fontSizePercent: number): number {
  return Math.max(14, Math.min(width, height) * 0.032) * (fontSizePercent / 100);
}

/** If the widest line would not fit inside the margins, everything shrinks by the same ratio. */
function fittedBaseSize(initial: number, textWidth: number, width: number, marginPx: number): number {
  const boxWidth = textWidth + initial * 0.72 * 2;
  const available = Math.max(1, width - marginPx * 2);
  return boxWidth > available ? initial * (available / boxWidth) : initial;
}

function resolveAlignment(setting: StampSettings["align"], isRight: boolean): Alignment {
  if (setting === "auto") return isRight ? "right" : "left";
  return setting;
}

export function computeStampGeometry(
  width: number,
  height: number,
  textLines: string[],
  settings: StampSettings,
  measure: TextMeasurer,
): StampGeometry {
  const family = fontFamilyFor(settings.font);
  const marginPx = (Math.min(width, height) * settings.margin) / 100;
  const initial = scaledBaseSize(width, height, settings.fontSize);
  const baseSize = fittedBaseSize(initial, widestLine(textLines, initial, family, measure), width, marginPx);
  const lineHeight = baseSize * 1.35;
  const padX = baseSize * 0.72;
  const padY = baseSize * 0.55;
  const boxWidth = widestLine(textLines, baseSize, family, measure) + padX * 2;
  const boxHeight = textLines.length * lineHeight + padY * 2 - (lineHeight - baseSize);
  const isRight = settings.position === "tr" || settings.position === "br";
  const isBottom = settings.position === "bl" || settings.position === "br";
  const boxX = isRight ? width - marginPx - boxWidth : marginPx;
  const boxY = isBottom ? height - marginPx - boxHeight : marginPx;
  const alignment = resolveAlignment(settings.align, isRight);
  const anchorX = alignment === "center" ? boxX + boxWidth / 2 : alignment === "right" ? boxX + boxWidth - padX : boxX + padX;
  const bandHeight = boxHeight + marginPx * 0.6;
  return {
    baseSize, marginPx, boxX, boxY, boxWidth, boxHeight, isBottom, alignment, anchorX,
    bandY: isBottom ? height - bandHeight : 0,
    bandHeight,
    lines: textLines.map((text, index) => ({ text, fontCss: lineFont(index, baseSize, family), y: boxY + padY + index * lineHeight })),
  };
}
