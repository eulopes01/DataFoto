import { invoke } from "@tauri-apps/api/core";

import type { QuickStampGateway } from "../application/quickStampService";

export class TauriQuickStampGateway implements QuickStampGateway {
  chooseSourceFolder(): Promise<unknown> {
    return invoke<unknown>("quick_choose_source_folder");
  }

  chooseOutputFolder(): Promise<unknown> {
    return invoke<unknown>("quick_choose_output_folder");
  }

  readPhoto(index: number): Promise<unknown> {
    return invoke<unknown>("quick_read_photo", { index });
  }

  savePhoto(index: number, image: Uint8Array, payload: Uint8Array | null): Promise<unknown> {
    const hasPayload = payload !== null && payload.length > 0;
    const body = new Uint8Array((hasPayload ? payload.length : 0) + image.length);
    if (hasPayload) body.set(payload, 0);
    body.set(image, hasPayload ? payload.length : 0);
    const headers: Record<string, string> = { "x-batch-index": String(index) };
    if (hasPayload) headers["x-payload-length"] = String(payload.length);
    return invoke<unknown>("quick_save_photo", body, { headers });
  }
}
