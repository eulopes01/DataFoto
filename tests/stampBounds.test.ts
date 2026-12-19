import { describe, expect, it } from "vitest";

import { stampRegion } from "../src/domain/stampBounds";
import { computeStampGeometry, type TextMeasurer } from "../src/domain/stampLayout";
import { createDefaultSettings, type BackgroundStyle, type StampPosition } from "../src/domain/stampSettings";

const measure: TextMeasurer = (text, fontCss) => text.length * Number(/(\d+(?:\.\d+)?)px/.exec(fontCss)?.[1] ?? "10") * 0.5;
const lines = ["01/05/2024  10:20", "Quarta-feira", "-23.52350, -46.84070"];
const STYLES: BackgroundStyle[] = ["shadow", "band", "card", "camera"];
const POSITIONS: StampPosition[] = ["tl", "tr", "bl", "br"];

function regionFor(bgStyle: BackgroundStyle, position: StampPosition, width = 1280, height = 854) {
  const settings = { ...createDefaultSettings(), bgStyle, position };
  const geometry = computeStampGeometry(width, height, lines, settings, measure);
  return { region: stampRegion(geometry, settings, width, height), geometry };
}

describe("stampRegion", () => {
  it.each(STYLES.flatMap((style) => POSITIONS.map((position) => [style, position] as const)))("stays inside the photo (%s, %s)", (style, position) => {
    const { region } = regionFor(style, position);
    expect(region.x).toBeGreaterThanOrEqual(0);
    expect(region.y).toBeGreaterThanOrEqual(0);
    expect(region.x + region.width).toBeLessThanOrEqual(1280);
    expect(region.y + region.height).toBeLessThanOrEqual(854);
    expect(Number.isInteger(region.x + region.y + region.width + region.height)).toBe(true);
  });

  it.each(STYLES.flatMap((style) => POSITIONS.map((position) => [style, position] as const)))("covers the whole text box (%s, %s)", (style, position) => {
    const { region, geometry } = regionFor(style, position);
    expect(region.x).toBeLessThanOrEqual(geometry.boxX);
    expect(region.y).toBeLessThanOrEqual(geometry.boxY);
    expect(region.x + region.width).toBeGreaterThanOrEqual(geometry.boxX + geometry.boxWidth);
    expect(region.y + region.height).toBeGreaterThanOrEqual(geometry.boxY + geometry.boxHeight);
  });

  it("covers the full width for a band, and leaves room for a soft shadow around the text", () => {
    const band = regionFor("band", "bl").region;
    expect([band.x, band.width]).toEqual([0, 1280]);
    const shadow = regionFor("shadow", "bl");
    expect(shadow.region.width).toBeGreaterThan(shadow.geometry.boxWidth);
  });

  it("never returns an empty region, even for a tiny photo", () => {
    const { region } = regionFor("card", "tl", 20, 12);
    expect(region.width).toBeGreaterThanOrEqual(1);
    expect(region.height).toBeGreaterThanOrEqual(1);
  });
});
