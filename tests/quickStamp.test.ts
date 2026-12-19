import { describe, expect, it } from "vitest";

import { runQuickStamp, type QuickStampPorts } from "../src/application/quickStampRunner";
import { QuickStampService, type QuickStampGateway } from "../src/application/quickStampService";
import type { ItemResult } from "../src/domain/photoMetadata";
import { completeItem } from "./fixtures";

const withDate: ItemResult = completeItem();
const withoutDate: ItemResult = { ...withDate, metadata: withDate.metadata === null ? null : { ...withDate.metadata, capturedAtLocal: null } };

function ports(results: Record<string, ItemResult>, overrides: Partial<QuickStampPorts> = {}) {
  const saved: number[] = [];
  const asked: string[] = [];
  const value: QuickStampPorts = {
    readPhoto: async (index) => new Uint8Array([index + 1]),
    readExif: async (fileName) => (asked.push(fileName), results[fileName] ?? withDate),
    stamp: async (bytes) => ({ image: bytes, payload: null }),
    savePhoto: async (index) => void saved.push(index),
    ...overrides,
  };
  return { value, saved, asked };
}

describe("runQuickStamp", () => {
  it("stamps photos that have a date and skips the ones that do not", async () => {
    const { value, saved } = ports({ "b.jpg": withoutDate });
    const report = await runQuickStamp(["a.jpg", "sub/b.jpg", "c.jpg"], value);
    expect(report).toMatchObject({ saved: 2, skippedWithoutDate: ["sub/b.jpg"], failures: [], wasCancelled: false });
    expect(saved).toEqual([0, 2]);
  });

  it("asks for the EXIF using only the file name, never the folders", async () => {
    const { value, asked } = ports({});
    await runQuickStamp(["deep/er/a.jpg"], value);
    expect(asked).toEqual(["a.jpg"]);
  });

  it("one failing photo does not stop the others and shows no system text", async () => {
    const { value, saved } = ports({}, { readPhoto: async (index) => { if (index === 1) throw new Error("C:\\secret\\path"); return new Uint8Array([1]); } });
    const report = await runQuickStamp(["a.jpg", "b.jpg", "c.jpg"], value);
    expect(report.saved).toBe(2);
    expect(report.failures).toEqual([{ fileName: "b.jpg", code: "unexpected-error" }]);
    expect(saved).toEqual([0, 2]);
  });

  it("reports a native error code for a photo that cannot be read as an image", async () => {
    const broken: ItemResult = { ...withDate, errorCode: "unsupported-format", metadata: null };
    const report = await runQuickStamp(["a.jpg"], ports({ "a.jpg": broken }).value);
    expect(report.failures).toEqual([{ fileName: "a.jpg", code: "unsupported-format" }]);
  });

  it("can be cancelled between photos and reports progress", async () => {
    const { value, saved } = ports({});
    const steps: number[] = [];
    let cancel = false;
    const report = await runQuickStamp(["a.jpg", "b.jpg", "c.jpg"], value, {
      onProgress: (progress) => { steps.push(progress.done); cancel = progress.done === 1; },
      isCancelled: () => cancel,
    });
    expect(report.wasCancelled).toBe(true);
    expect(saved).toEqual([0]);
    expect(steps).toEqual([1]);
  });
});

describe("QuickStampService", () => {
  const gateway = (overrides: Partial<QuickStampGateway>): QuickStampGateway => ({
    chooseSourceFolder: async () => null,
    chooseOutputFolder: async () => true,
    readPhoto: async () => new ArrayBuffer(2),
    savePhoto: async () => "a-geostamp.jpg",
    ...overrides,
  });

  it("gives the names, or null when cancelled", async () => {
    expect(await new QuickStampService(gateway({ chooseSourceFolder: async () => ({ names: ["a.jpg"] }) })).chooseSourceFolder()).toEqual(["a.jpg"]);
    expect(await new QuickStampService(gateway({})).chooseSourceFolder()).toBeNull();
  });

  it("refuses malformed answers", async () => {
    await expect(new QuickStampService(gateway({ chooseSourceFolder: async () => ({ names: [] }) })).chooseSourceFolder()).rejects.toMatchObject({ code: "invalid-response" });
    await expect(new QuickStampService(gateway({ chooseSourceFolder: async () => ({ names: [1] }) })).chooseSourceFolder()).rejects.toMatchObject({ code: "invalid-response" });
    await expect(new QuickStampService(gateway({ readPhoto: async () => [1, 2] })).readPhoto(0)).rejects.toMatchObject({ code: "invalid-response" });
    await expect(new QuickStampService(gateway({ savePhoto: async () => 5 })).savePhoto(0, new Uint8Array(1), null)).rejects.toMatchObject({ code: "invalid-response" });
  });

  it("returns photo bytes", async () => {
    expect((await new QuickStampService(gateway({})).readPhoto(0)).length).toBe(2);
  });
});
