import { describe, expect, it } from "vitest";

import { stylePresetSchema } from "../src/application/stylePresetSchema";
import { StylePresetService, type StylePresetGateway } from "../src/application/stylePresetService";
import { DEFAULT_EXPORT_SETTINGS, DEFAULT_STAMP_SETTINGS } from "../src/domain/stampSettings";
import { applyPresetStyle, createPreset, settingsFromPreset } from "../src/domain/stylePreset";

const settings = { ...DEFAULT_STAMP_SETTINGS, date: "2024-05-01", time: "10:00:00", lat: "-23.5", lon: "-46.6", position: "tr" as const, fontSize: 120 };

describe("style presets", () => {
  it("keeps the look and drops the data that belongs to each photo", () => {
    const preset = createPreset("  Obra  ", settings, DEFAULT_EXPORT_SETTINGS);
    expect(preset.name).toBe("Obra");
    expect(preset.style).not.toHaveProperty("date");
    expect(preset.style).not.toHaveProperty("lat");
    expect(preset.style.position).toBe("tr");
    expect(stylePresetSchema.safeParse(preset).success).toBe(true);
  });

  it("applying a preset keeps the photo data of the target", () => {
    const target = { ...DEFAULT_STAMP_SETTINGS, date: "2020-01-02", lat: "1", lon: "2" };
    applyPresetStyle(target, createPreset("x", settings, DEFAULT_EXPORT_SETTINGS));
    expect(target).toMatchObject({ date: "2020-01-02", lat: "1", position: "tr", fontSize: 120 });
  });

  it("builds empty photo data for Quick Stamp", () => {
    expect(settingsFromPreset(createPreset("x", settings, DEFAULT_EXPORT_SETTINGS))).toMatchObject({ date: "", time: "", lat: "", lon: "", position: "tr" });
  });

  it("the schema rejects bad names, odd values and extra fields", () => {
    const good = createPreset("ok", settings, DEFAULT_EXPORT_SETTINGS);
    const bad = [
      { ...good, name: "" },
      { ...good, name: " padded" },
      { ...good, name: "x".repeat(41) },
      { ...good, name: "line\nbreak" },
      { ...good, extra: 1 },
      { ...good, style: { ...good.style, fontSize: 999 } },
      { ...good, style: { ...good.style, color: "red" } },
      { ...good, style: { ...good.style, font: "comic" } },
      { ...good, export: { mime: "image/gif", jpegQuality: 90 } },
    ];
    for (const candidate of bad) expect(stylePresetSchema.safeParse(candidate).success).toBe(false);
  });
});

describe("StylePresetService", () => {
  const good = createPreset("ok", settings, DEFAULT_EXPORT_SETTINGS);
  const gateway = (answer: unknown): StylePresetGateway & { sent: unknown[] } => {
    const sent: unknown[] = [];
    return { sent, list: async () => answer, save: async (preset) => (sent.push(preset), answer), remove: async () => answer };
  };

  it("returns validated lists", async () => {
    expect(await new StylePresetService(gateway([good])).list()).toEqual([good]);
  });

  it("refuses an unexpected answer from the native side", async () => {
    await expect(new StylePresetService(gateway([{ name: "x" }])).list()).rejects.toMatchObject({ code: "invalid-response" });
    await expect(new StylePresetService(gateway("nope")).list()).rejects.toMatchObject({ code: "invalid-response" });
  });

  it("never sends an invalid style to the native side", async () => {
    const fake = gateway([good]);
    await expect(new StylePresetService(fake).save({ ...good, name: "" })).rejects.toMatchObject({ code: "invalid-preset" });
    expect(fake.sent).toHaveLength(0);
  });
});
