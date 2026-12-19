import { MAX_FILE_BYTES, MAX_PIXELS } from "../domain/limits";

/** Reads at most one byte more than the limit, so the native side can report "too large" without loading a huge file. */
export async function readFileBytes(file: Blob): Promise<Uint8Array> {
  return new Uint8Array(await file.slice(0, MAX_FILE_BYTES + 1).arrayBuffer());
}

/** Decodes with the browser, refusing images with more pixels than the limit. The native side also checks the header first. */
export async function decodeImage(blob: Blob): Promise<ImageBitmap> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(blob);
  } catch {
    throw { code: "image-decode-failed" };
  }
  if (bitmap.width * bitmap.height > MAX_PIXELS) {
    bitmap.close();
    throw { code: "image-too-large" };
  }
  return bitmap;
}

export async function encodeCanvas(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, mime === "image/jpeg" ? quality : undefined));
  if (blob === null) throw { code: "encode-failed" };
  return new Uint8Array(await blob.arrayBuffer());
}
