import { invoke } from "@tauri-apps/api/core";

import type { PhotoGateway } from "../application/photoGateway";
import type { ExportFormat } from "../domain/photoMetadata";

const MAX_NAME_CHARS = 128;

/** Header values must be plain ASCII, so the name travels percent-encoded. It is display-only on the native side. */
function encodeName(fileName: string): string {
  try {
    return encodeURIComponent(fileName.slice(0, MAX_NAME_CHARS));
  } catch {
    return "unnamed";
  }
}

function sendBytes(command: string, bytes: Uint8Array, headers: Record<string, string>): Promise<unknown> {
  return invoke<unknown>(command, bytes, { headers });
}

/** With stamp data the body is the data followed by the image, and a header says where the image starts. */
function sendImage(command: string, image: Uint8Array, payload: Uint8Array | null, headers: Record<string, string>): Promise<unknown> {
  if (payload === null || payload.length === 0) return sendBytes(command, image, headers);
  const body = new Uint8Array(payload.length + image.length);
  body.set(payload, 0);
  body.set(image, payload.length);
  return sendBytes(command, body, { ...headers, "x-payload-length": String(payload.length) });
}

/** Photos go as a raw binary body, never as a JSON array of numbers. */
export class TauriPhotoGateway implements PhotoGateway {
  extractExif(fileName: string, bytes: Uint8Array): Promise<unknown> {
    return sendBytes("extract_exif", bytes, { "x-file-name": encodeName(fileName) });
  }

  extractExifBatchItem(index: number, fileName: string, bytes: Uint8Array): Promise<unknown> {
    return sendBytes("extract_exif_batch_item", bytes, { "x-file-name": encodeName(fileName), "x-batch-index": String(index) });
  }

  decodeHeif(bytes: Uint8Array): Promise<unknown> {
    return sendBytes("decode_heif_photo", bytes, {});
  }

  exportLastResults(format: ExportFormat): Promise<unknown> {
    return invoke<unknown>("export_last_results", { format });
  }

  readStampPayload(bytes: Uint8Array): Promise<unknown> {
    return sendBytes("read_stamp_payload", bytes, {});
  }

  saveStampedImage(fileName: string, bytes: Uint8Array, payload: Uint8Array | null): Promise<unknown> {
    return sendImage("save_stamped_image", bytes, payload, { "x-file-name": encodeName(fileName) });
  }

  chooseOutputFolder(): Promise<unknown> {
    return invoke<unknown>("choose_output_folder");
  }

  saveStampedImageInFolder(fileName: string, bytes: Uint8Array, payload: Uint8Array | null): Promise<unknown> {
    return sendImage("save_stamped_image_in_folder", bytes, payload, { "x-file-name": encodeName(fileName) });
  }
}
