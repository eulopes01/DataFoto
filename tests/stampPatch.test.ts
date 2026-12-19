import { describe, expect, it } from "vitest";

import { DEFAULT_EXPORT_SETTINGS, DEFAULT_STAMP_SETTINGS } from "../src/domain/stampSettings";
import { createPreset } from "../src/domain/stylePreset";
import { createStampPayload } from "../src/infrastructure/stampPatch";

describe("edit data is opt-in", () => {
  it("is off by default", () => {
    expect(DEFAULT_EXPORT_SETTINGS.embedEditData).toBe(false);
  });

  it("nothing is packed unless the user allowed it, so no original pixels leave in the file", async () => {
    const source = {} as CanvasImageSource;
    expect(await createStampPayload(source, 100, 100, DEFAULT_STAMP_SETTINGS, DEFAULT_EXPORT_SETTINGS)).toBeNull();
  });

  it("a saved style never carries the privacy choice", () => {
    const preset = createPreset("x", DEFAULT_STAMP_SETTINGS, { ...DEFAULT_EXPORT_SETTINGS, embedEditData: true });
    expect(preset.export).toEqual({ mime: "image/jpeg", jpegQuality: 92 });
  });
});
