import { describe, expect, it } from "vitest";

import { parseRasterMessage } from "../src/infrastructure/heifRaster";

function message(width: number, height: number, pixelBytes: number): ArrayBuffer {
  const buffer = new ArrayBuffer(8 + pixelBytes);
  const view = new DataView(buffer);
  view.setUint32(0, width, true);
  view.setUint32(4, height, true);
  return buffer;
}

describe("parseRasterMessage", () => {
  it("accepts a message whose size matches its header", () => {
    const raster = parseRasterMessage(message(3, 2, 3 * 2 * 4));
    expect([raster.width, raster.height, raster.pixels.length]).toEqual([3, 2, 24]);
  });

  it.each([
    ["too short for a header", new ArrayBuffer(4)],
    ["empty", new ArrayBuffer(0)],
    ["pixels missing", message(3, 2, 8)],
    ["extra bytes", message(3, 2, 40)],
    ["zero width", message(0, 2, 0)],
    ["zero height", message(2, 0, 0)],
    ["a header that promises a huge image", message(60000, 60000, 16)],
  ])("rejects a message that is %s", (_name, buffer) => {
    expect(() => parseRasterMessage(buffer)).toThrow(expect.objectContaining({ code: "image-decode-failed" }));
  });
});
