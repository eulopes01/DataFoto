import { describe, expect, it } from "vitest";

import { computeStampGeometry, type TextMeasurer } from "../src/domain/stampLayout";
import { createDefaultSettings, type StampSettings } from "../src/domain/stampSettings";

const measure: TextMeasurer = (text, fontCss) => {
  const size = Number(/(\d+(?:\.\d+)?)px/.exec(fontCss)?.[1] ?? "10");
  return text.length * size * 0.5;
};

const lines = ["01/05/2024  10:20", "Quarta-feira", "-23.52350, -46.84070"];

function geometry(overrides: Partial<StampSettings> = {}, width = 1280, height = 854) {
  return computeStampGeometry(width, height, lines, { ...createDefaultSettings(), ...overrides }, measure);
}

describe("computeStampGeometry", () => {
  it("scales from the shorter side, like the specification", () => {
    expect(geometry().baseSize).toBeCloseTo(854 * 0.032, 5);
    expect(geometry({ fontSize: 150 }).baseSize).toBeCloseTo(854 * 0.032 * 1.5, 5);
  });

  it("keeps the same proportions on a 4K photo", () => {
    const small = geometry({}, 1280, 854);
    const large = geometry({}, 3840, 2562);
    expect(large.baseSize / small.baseSize).toBeCloseTo(3, 1);
  });

  it("places the box in each corner using the margin", () => {
    const margin = (854 * 3.5) / 100;
    const bottomLeft = geometry({ position: "bl" });
    expect(bottomLeft.boxX).toBeCloseTo(margin, 5);
    expect(bottomLeft.boxY + bottomLeft.boxHeight).toBeCloseTo(854 - margin, 5);
    const topRight = geometry({ position: "tr" });
    expect(topRight.boxX + topRight.boxWidth).toBeCloseTo(1280 - margin, 5);
    expect(topRight.boxY).toBeCloseTo(margin, 5);
  });

  it("aligns automatically to the side of the corner", () => {
    expect(geometry({ position: "bl" }).alignment).toBe("left");
    expect(geometry({ position: "br" }).alignment).toBe("right");
    expect(geometry({ position: "br", align: "center" }).alignment).toBe("center");
  });

  it("anchors the text inside the padding for left alignment", () => {
    const result = geometry({ position: "bl" });
    expect(result.anchorX).toBeCloseTo(result.boxX + result.baseSize * 0.72, 5);
  });

  it("makes the first line heavier and the others smaller", () => {
    const [first, second] = geometry().lines;
    expect(first?.fontCss.startsWith("600 ")).toBe(true);
    expect(second?.fontCss.startsWith("500 ")).toBe(true);
  });

  it("shrinks a stamp that would not fit inside the photo", () => {
    const longLines = ["x".repeat(200)];
    const result = computeStampGeometry(400, 300, longLines, createDefaultSettings(), measure);
    expect(result.boxWidth).toBeLessThanOrEqual(400 - result.marginPx * 2 + 0.001);
  });

  it("uses a full-width band anchored at the bottom or the top", () => {
    expect(geometry({ position: "bl" }).bandY).toBeGreaterThan(0);
    expect(geometry({ position: "tl" }).bandY).toBe(0);
  });
});
