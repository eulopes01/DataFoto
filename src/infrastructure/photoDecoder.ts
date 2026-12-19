import { errorCodeOf } from "../application/errorCode";
import type { PhotoService } from "../application/photoService";
import { parseRasterMessage } from "./heifRaster";
import { decodeImage, readFileBytes } from "./imageFiles";

export type PhotoDecoder = (blob: Blob) => Promise<ImageBitmap>;

async function decodeNatively(service: PhotoService, blob: Blob): Promise<ImageBitmap> {
  const raster = parseRasterMessage(await service.decodeHeif(await readFileBytes(blob)));
  return createImageBitmap(new ImageData(raster.pixels, raster.width, raster.height));
}

/**
 * Decodes with the WebView first. When it cannot (HEIC, the iPhone default, is not supported on every system),
 * the Rust side decodes it. If both fail, the error is the WebView's, so the user sees one clear message.
 */
export function createPhotoDecoder(service: PhotoService): PhotoDecoder {
  return async (blob) => {
    try {
      return await decodeImage(blob);
    } catch (webViewError) {
      if (errorCodeOf(webViewError) !== "image-decode-failed") throw webViewError;
      try {
        return await decodeNatively(service, blob);
      } catch {
        throw webViewError;
      }
    }
  };
}
