import type { StampPayload } from "../application/stampPayload";

/**
 * Puts the photo's own pixels back where the stamp was, giving the clean photo.
 * Returns `null` if the stamp data does not fit this image; the photo is then opened as an ordinary one.
 */
export async function restoreCleanImage(stamped: ImageBitmap, stamp: StampPayload): Promise<ImageBitmap | null> {
  const { envelope, patch } = stamp;
  if (stamped.width !== envelope.imageWidth || stamped.height !== envelope.imageHeight) return null;
  const { region } = envelope;
  let patchBitmap: ImageBitmap;
  try {
    patchBitmap = await createImageBitmap(new Blob([patch as BlobPart], { type: envelope.patchMime }));
  } catch {
    return null;
  }
  try {
    if (patchBitmap.width !== region.width || patchBitmap.height !== region.height) return null;
    const canvas = document.createElement("canvas");
    canvas.width = stamped.width;
    canvas.height = stamped.height;
    const context = canvas.getContext("2d");
    if (context === null) return null;
    context.drawImage(stamped, 0, 0);
    context.clearRect(region.x, region.y, region.width, region.height);
    context.drawImage(patchBitmap, region.x, region.y);
    return await createImageBitmap(canvas);
  } finally {
    patchBitmap.close();
  }
}
