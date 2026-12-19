import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { PhotoService } from "../src/application/photoService";
import { createPhotoDecoder } from "../src/infrastructure/photoDecoder";

const bitmapFromWebView = { width: 10, height: 10, close: vi.fn() } as unknown as ImageBitmap;
const bitmapFromRust = { width: 2, height: 1, close: vi.fn() } as unknown as ImageBitmap;

function rasterMessage(): ArrayBuffer {
  const buffer = new ArrayBuffer(8 + 2 * 1 * 4);
  const view = new DataView(buffer);
  view.setUint32(0, 2, true);
  view.setUint32(4, 1, true);
  return buffer;
}

function stubService(decodeHeif: () => Promise<ArrayBuffer>): PhotoService {
  return { decodeHeif } as unknown as PhotoService;
}

beforeEach(() => {
  vi.stubGlobal("ImageData", class { constructor(readonly data: Uint8ClampedArray, readonly width: number, readonly height: number) {} });
});

afterEach(() => vi.unstubAllGlobals());

describe("createPhotoDecoder", () => {
  it("uses the WebView when it can decode the photo", async () => {
    vi.stubGlobal("createImageBitmap", async () => bitmapFromWebView);
    const decodeHeif = vi.fn(async () => rasterMessage());
    const decoded = await createPhotoDecoder(stubService(decodeHeif))(new Blob([new Uint8Array(4)]));
    expect(decoded).toBe(bitmapFromWebView);
    expect(decodeHeif).not.toHaveBeenCalled();
  });

  it("falls back to the native decoder when the WebView cannot decode (HEIC)", async () => {
    vi.stubGlobal("createImageBitmap", async (source: unknown) => {
      if (source instanceof Blob) throw new Error("not supported");
      return bitmapFromRust;
    });
    const decoded = await createPhotoDecoder(stubService(async () => rasterMessage()))(new Blob([new Uint8Array(4)]));
    expect(decoded).toBe(bitmapFromRust);
  });

  it("keeps the WebView's error when the native decoder fails too", async () => {
    vi.stubGlobal("createImageBitmap", async () => {
      throw new Error("not supported");
    });
    const decoder = createPhotoDecoder(stubService(async () => Promise.reject({ code: "unsupported-format" })));
    await expect(decoder(new Blob([new Uint8Array(4)]))).rejects.toEqual({ code: "image-decode-failed" });
  });

  it("rejects a native answer whose size does not match its header", async () => {
    vi.stubGlobal("createImageBitmap", async () => {
      throw new Error("not supported");
    });
    const decoder = createPhotoDecoder(stubService(async () => new ArrayBuffer(12)));
    await expect(decoder(new Blob([new Uint8Array(4)]))).rejects.toEqual({ code: "image-decode-failed" });
  });

  it("does not try the native decoder for an image that is too large", async () => {
    vi.stubGlobal("createImageBitmap", async () => ({ width: 20000, height: 20000, close: vi.fn() }));
    const decodeHeif = vi.fn(async () => rasterMessage());
    await expect(createPhotoDecoder(stubService(decodeHeif))(new Blob([new Uint8Array(4)]))).rejects.toEqual({ code: "image-too-large" });
    expect(decodeHeif).not.toHaveBeenCalled();
  });
});
