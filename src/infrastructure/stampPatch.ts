import { encodePayload, STAMP_FORMAT_VERSION, type StampEnvelope } from "../application/stampPayload";
import type { ExportSettings, StampSettings } from "../domain/stampSettings";
import { measureStampRegion } from "./canvasStampRenderer";
import { encodeCanvas } from "./imageFiles";

/** The covered area is kept at high quality, so undoing the stamp later leaves no visible difference. */
const PATCH_JPEG_QUALITY = 0.95;
const MAX_PATCH_BYTES = 12 * 1024 * 1024;

/**
 * Packs what is needed to edit the stamp later: the stamp's settings and the photo's own pixels under it.
 * Returns `null` when the user has not allowed it, when nothing is stamped, or when the covered area is too big to keep.
 */
export async function createStampPayload(
  source: CanvasImageSource,
  width: number,
  height: number,
  settings: StampSettings,
  exportSettings: ExportSettings,
): Promise<Uint8Array | null> {
  if (!exportSettings.embedEditData) return null;
  const patchCanvas = document.createElement("canvas");
  const context = patchCanvas.getContext("2d");
  if (context === null) return null;
  const region = measureStampRegion(context, width, height, settings);
  if (region === null) return null;
  patchCanvas.width = region.width;
  patchCanvas.height = region.height;
  context.drawImage(source, region.x, region.y, region.width, region.height, 0, 0, region.width, region.height);
  const patch = await encodeCanvas(patchCanvas, exportSettings.mime, PATCH_JPEG_QUALITY);
  if (patch.length > MAX_PATCH_BYTES) return null;
  const envelope: StampEnvelope = { version: STAMP_FORMAT_VERSION, imageWidth: width, imageHeight: height, region, patchMime: exportSettings.mime, settings: { ...settings } };
  return encodePayload(envelope, patch);
}
