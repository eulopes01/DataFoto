import type { ExifStampFields } from "../application/exifPrefill";
import type { StampImageFunction } from "../application/batchRunner";
import { applyExifFields } from "../application/exifPrefill";
import type { ExportSettings, StampSettings } from "../domain/stampSettings";
import { drawStampedImage } from "./canvasStampRenderer";
import { encodeCanvas } from "./imageFiles";
import type { PhotoDecoder } from "./photoDecoder";

/**
 * Builds the function that stamps one photo for a batch: decode, draw with the photo's own EXIF,
 * encode. The current style is read when each photo starts, and the bitmap is always released.
 */
export function createBatchStamper(getSettings: () => StampSettings, getExport: () => ExportSettings, decodePhoto: PhotoDecoder): StampImageFunction {
  return async (bytes: Uint8Array, fields: ExifStampFields): Promise<Uint8Array> => {
    const bitmap = await decodePhoto(new Blob([bytes as BlobPart]));
    try {
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const context = canvas.getContext("2d");
      if (context === null) throw { code: "encode-failed" };
      drawStampedImage(context, bitmap, bitmap.width, bitmap.height, applyExifFields(getSettings(), fields, false));
      const { mime, jpegQuality } = getExport();
      return await encodeCanvas(canvas, mime, jpegQuality / 100);
    } finally {
      bitmap.close();
    }
  };
}
