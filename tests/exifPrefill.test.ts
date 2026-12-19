import { describe, expect, it } from "vitest";

import { applyExifFields, describeDataOrigin, stampFieldsFromResult } from "../src/application/exifPrefill";
import { createDefaultSettings, DEMO_LOCATION } from "../src/domain/stampSettings";
import { completeItem, failedItem } from "./fixtures";

describe("stampFieldsFromResult", () => {
  it("splits the local capture time and rounds the coordinates to five decimals", () => {
    expect(stampFieldsFromResult(completeItem())).toEqual({
      date: "2024-05-01", time: "10:20:30", lat: "-23.55000", lon: "-46.63333",
    });
  });

  it("returns empty fields for failures and photos without EXIF", () => {
    const empty = { date: "", time: "", lat: "", lon: "" };
    expect(stampFieldsFromResult(failedItem("unsupported-format"))).toEqual(empty);
    const noExif = completeItem();
    noExif.metadata = { capturedAtLocal: null, utcOffset: null, gpsTimestampUtc: null, gpsPosition: null, cameraMake: null, cameraModel: null };
    expect(stampFieldsFromResult(noExif)).toEqual(empty);
  });

  it("ignores a capture time in an unexpected shape", () => {
    const item = completeItem();
    item.metadata!.capturedAtLocal = { value: "01/05/2024 10:20", source: "exif" };
    expect(stampFieldsFromResult(item).date).toBe("");
  });
});

describe("applyExifFields", () => {
  const fields = stampFieldsFromResult(completeItem());

  it("replaces date, time and coordinates", () => {
    const applied = applyExifFields(createDefaultSettings(), fields, true);
    expect(applied).toMatchObject({ date: "2024-05-01", time: "10:20:30", lat: "-23.55000", lon: "-46.63333" });
  });

  it("clears the sample coordinates when the photo has no GPS", () => {
    const noGps = { ...fields, lat: "", lon: "" };
    expect(applyExifFields(createDefaultSettings(), noGps, true)).toMatchObject({ lat: "", lon: "" });
  });

  it("keeps the current date and time when editing a photo that has none", () => {
    const base = { ...createDefaultSettings(), date: "2026-12-18", time: "21:00:00" };
    const applied = applyExifFields(base, { date: "", time: "", lat: "", lon: "" }, true);
    expect(applied).toMatchObject({ date: "2026-12-18", time: "21:00:00" });
  });

  it("clears date and time in a batch, so a wrong value is never stamped", () => {
    const base = { ...createDefaultSettings(), date: "2026-12-18", time: "21:00:00" };
    const applied = applyExifFields(base, { date: "", time: "", lat: "", lon: "" }, false);
    expect(applied).toMatchObject({ date: "", time: "" });
  });

  it("drops the sample place name but keeps a name the user typed", () => {
    expect(applyExifFields(createDefaultSettings(), fields, true).location).toBe("");
    const typed = { ...createDefaultSettings(), location: "Obra Centro" };
    expect(applyExifFields(typed, fields, true).location).toBe("Obra Centro");
    expect(DEMO_LOCATION).toBe("Carapicuíba - SP");
  });
});

describe("describeDataOrigin", () => {
  const fields = stampFieldsFromResult(completeItem());

  it("reports exif, edited and manual data", () => {
    const applied = applyExifFields(createDefaultSettings(), fields, true);
    expect(describeDataOrigin(applied, fields)).toBe("exif");
    expect(describeDataOrigin({ ...applied, lat: "10.00000" }, fields)).toBe("exif-edited");
    expect(describeDataOrigin(applied, null)).toBe("manual");
  });

  it("treats a photo with no usable EXIF as manual", () => {
    expect(describeDataOrigin(createDefaultSettings(), { date: "", time: "", lat: "", lon: "" })).toBe("manual");
  });
});
