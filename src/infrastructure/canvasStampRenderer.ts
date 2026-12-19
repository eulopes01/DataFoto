import { buildStampLines } from "../domain/stampText";
import { computeStampGeometry, type StampGeometry } from "../domain/stampLayout";
import type { StampSettings } from "../domain/stampSettings";
import { stampRegion, type Region } from "../domain/stampBounds";

const CAMERA_TEXT_COLOR = "#FFB020";

function traceRoundedRectangle(context: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number): void {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.arcTo(x + width, y, x + width, y + height, radius);
  context.arcTo(x + width, y + height, x, y + height, radius);
  context.arcTo(x, y + height, x, y, radius);
  context.arcTo(x, y, x + width, y, radius);
  context.closePath();
}

function drawBackground(context: CanvasRenderingContext2D, geometry: StampGeometry, settings: StampSettings, width: number): void {
  if (settings.bgStyle === "band") {
    context.fillStyle = "rgba(10, 11, 14, 0.58)";
    context.fillRect(0, geometry.bandY, width, geometry.bandHeight);
  } else if (settings.bgStyle === "card") {
    context.fillStyle = "rgba(12, 13, 18, 0.78)";
    traceRoundedRectangle(context, geometry.boxX, geometry.boxY, geometry.boxWidth, geometry.boxHeight, Math.min(14, geometry.baseSize * 0.45));
    context.fill();
    context.strokeStyle = "rgba(255, 255, 255, 0.14)";
    context.lineWidth = Math.max(1, geometry.baseSize * 0.04);
    context.stroke();
  }
}

function applyTextShadow(context: CanvasRenderingContext2D, geometry: StampGeometry, settings: StampSettings): void {
  const isCamera = settings.bgStyle === "camera";
  if (settings.bgStyle !== "shadow" && !isCamera) return;
  context.shadowColor = isCamera ? "rgba(0,0,0,0.85)" : "rgba(0,0,0,0.72)";
  context.shadowBlur = geometry.baseSize * 0.35;
  context.shadowOffsetX = 0;
  context.shadowOffsetY = geometry.baseSize * 0.08;
}

function drawTextLines(context: CanvasRenderingContext2D, geometry: StampGeometry, settings: StampSettings): void {
  context.textAlign = geometry.alignment;
  context.textBaseline = "top";
  context.fillStyle = settings.bgStyle === "camera" ? CAMERA_TEXT_COLOR : settings.color;
  for (const line of geometry.lines) {
    context.font = line.fontCss;
    context.fillText(line.text, geometry.anchorX, line.y);
  }
}

function layoutStamp(context: CanvasRenderingContext2D, width: number, height: number, settings: StampSettings): StampGeometry | null {
  const lines = buildStampLines(settings);
  if (lines.length === 0) return null;
  const measure = (text: string, fontCss: string): number => {
    context.font = fontCss;
    return context.measureText(text).width;
  };
  return computeStampGeometry(width, height, lines, settings, measure);
}

/** The area of the photo that the stamp covers, or `null` when nothing is stamped. */
export function measureStampRegion(context: CanvasRenderingContext2D, width: number, height: number, settings: StampSettings): Region | null {
  const geometry = layoutStamp(context, width, height, settings);
  return geometry === null ? null : stampRegion(geometry, settings, width, height);
}

/** Draws the photo at its real resolution, then the stamp on top. All sizes derive from the photo size. */
export function drawStampedImage(
  context: CanvasRenderingContext2D,
  source: CanvasImageSource,
  width: number,
  height: number,
  settings: StampSettings,
): void {
  context.clearRect(0, 0, width, height);
  context.drawImage(source, 0, 0, width, height);
  const geometry = layoutStamp(context, width, height, settings);
  if (geometry === null) return;
  context.save();
  context.globalAlpha = settings.opacity / 100;
  drawBackground(context, geometry, settings, width);
  applyTextShadow(context, geometry, settings);
  drawTextLines(context, geometry, settings);
  context.restore();
}
