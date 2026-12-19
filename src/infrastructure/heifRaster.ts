import { MAX_HEIF_PIXELS } from "../domain/limits";

const HEADER_BYTES = 8;
const BYTES_PER_PIXEL = 4;

export interface Raster {
  width: number;
  height: number;
  pixels: Uint8ClampedArray<ArrayBuffer>;
}

/** The native answer is trusted only after its size matches its own header. */
export function parseRasterMessage(message: ArrayBuffer): Raster {
  if (message.byteLength < HEADER_BYTES) throw { code: "image-decode-failed" };
  const header = new DataView(message);
  const width = header.getUint32(0, true);
  const height = header.getUint32(4, true);
  const pixelCount = width * height;
  const isSane = width > 0 && height > 0 && pixelCount <= MAX_HEIF_PIXELS;
  if (!isSane || message.byteLength !== HEADER_BYTES + pixelCount * BYTES_PER_PIXEL) throw { code: "image-decode-failed" };
  return { width, height, pixels: new Uint8ClampedArray(message, HEADER_BYTES) };
}
