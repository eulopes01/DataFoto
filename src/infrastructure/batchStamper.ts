import type { ExifStampFields } from "../application/exifPrefill";
import type { StampedImage, StampImageFunction } from "../application/batchRunner";
import { applyExifFields } from "../application/exifPrefill";
import type { ExportSettings, StampSettings } from "../domain/stampSettings";
import { drawStampedImage } from "./canvasStampRenderer";
import { encodeCanvas } from "./imageFiles";
import type { PhotoDecoder } from "./photoDecoder";
import { createStampPayload } from "./stampPatch";

/**
 * Builds the function that stamps one photo for a batch: decode, draw with the photo's own EXIF,
 * encode. The current style is read when each photo starts, and the bitmap is always released.
 */
export function createBatchStamper(getSettings: () => StampSettings, getExport: () => ExportSettings, decodePhoto: PhotoDecoder): StampImageFunction {
  return async (bytes: Uint8Array, fields: ExifStampFields): Promise<StampedImage> => {
    const bitmap = await decodePhoto(new Blob([bytes as BlobPart]));
    try {
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const context = canvas.getContext("2d");
      if (context === null) throw { code: "encode-failed" };
      const settings = applyExifFields(getSettings(), fields, false);
      drawStampedImage(context, bitmap, bitmap.width, bitmap.height, settings);
      const exportSettings = getExport();
      const image = await encodeCanvas(canvas, exportSettings.mime, exportSettings.jpegQuality / 100);
      return { image, payload: await createStampPayload(bitmap, bitmap.width, bitmap.height, settings, exportSettings) };
    } finally {
      bitmap.close();
    }
  };
}
