import { describe, expect, it } from "vitest";

import { decodePayload, encodePayload, stampSettingsSchema, type StampEnvelope } from "../src/application/stampPayload";
import { createDefaultSettings } from "../src/domain/stampSettings";

const patch = new Uint8Array([9, 8, 7, 6, 5]);

function envelope(overrides: Record<string, unknown> = {}): StampEnvelope {
  return {
    version: 1,
    imageWidth: 200,
    imageHeight: 100,
    region: { x: 10, y: 60, width: 50, height: 30 },
    patchMime: "image/png",
    settings: createDefaultSettings(),
    ...overrides,
  } as StampEnvelope;
}

function rawPayload(json: string, rest: Uint8Array = patch): Uint8Array {
  const text = new TextEncoder().encode(json);
  const bytes = new Uint8Array(4 + text.length + rest.length);
  new DataView(bytes.buffer).setUint32(0, text.length, true);
  bytes.set(text, 4);
  bytes.set(rest, 4 + text.length);
  return bytes;
}

describe("stamp payload", () => {
  it("round-trips the settings and the covered-area image", () => {
    const decoded = decodePayload(encodePayload(envelope(), patch));
    expect(decoded.envelope).toEqual(envelope());
    expect(Array.from(decoded.patch)).toEqual(Array.from(patch));
  });

  it("refuses to write an envelope that does not make sense", () => {
    expect(() => encodePayload(envelope({ region: { x: 190, y: 0, width: 50, height: 30 } }), patch)).toThrow();
  });

  it.each([
    ["an unknown version", { version: 2 }],
    ["a region outside the photo", { region: { x: 180, y: 60, width: 50, height: 30 } }],
    ["an empty region", { region: { x: 0, y: 0, width: 0, height: 30 } }],
    ["a negative position", { region: { x: -1, y: 0, width: 5, height: 5 } }],
    ["a fractional size", { region: { x: 0, y: 0, width: 5.5, height: 5 } }],
    ["a huge photo", { imageWidth: 60000, imageHeight: 60000 }],
    ["an unknown image type", { patchMime: "image/svg+xml" }],
    ["an unknown extra field", { extra: "x" }],
  ])("rejects %s", (_name, overrides) => {
    const json = JSON.stringify({ ...envelope(), ...overrides });
    expect(() => decodePayload(rawPayload(json))).toThrow(expect.objectContaining({ code: "invalid-stamp-data" }));
  });

  it("rejects damaged framing without crashing", () => {
    const good = encodePayload(envelope(), patch);
    const lying = good.slice();
    new DataView(lying.buffer).setUint32(0, 1_000_000, true);
    for (const bytes of [new Uint8Array(0), new Uint8Array(3), good.subarray(0, 10), lying, rawPayload("not json"), rawPayload("{}"), rawPayload("[]")]) {
      expect(() => decodePayload(bytes)).toThrow(expect.objectContaining({ code: "invalid-stamp-data" }));
    }
  });

  it("rejects a payload that has no covered-area image", () => {
    expect(() => decodePayload(rawPayload(JSON.stringify(envelope()), new Uint8Array(0)))).toThrow();
  });

  it("rejects invalid UTF-8 in the envelope", () => {
    const bytes = new Uint8Array([4, 0, 0, 0, 0xff, 0xfe, 0xfd, 0xfc, 1]);
    expect(() => decodePayload(bytes)).toThrow(expect.objectContaining({ code: "invalid-stamp-data" }));
  });
});

describe("stamp settings from a file", () => {
  const base = createDefaultSettings();

  it.each([
    ["a color that is not hex", { color: "red; background: url(x)" }],
    ["an unknown font", { font: "comic" }],
    ["a size outside the slider range", { fontSize: 5000 }],
    ["a text that is not a number", { opacity: "100" }],
    ["a location that is too long", { location: "x".repeat(65) }],
    ["a date in the wrong shape", { date: "01/05/2024" }],
    ["a time in the wrong shape", { time: "10h20" }],
    ["a missing field", { showDate: undefined }],
    ["a field nobody knows", { admin: true }],
  ])("rejects %s", (_name, overrides) => {
    expect(stampSettingsSchema.safeParse({ ...base, ...overrides }).success).toBe(false);
  });

  it("accepts the defaults, and empty date and time", () => {
    expect(stampSettingsSchema.safeParse(base).success).toBe(true);
    expect(stampSettingsSchema.safeParse({ ...base, date: "", time: "" }).success).toBe(true);
  });
});
