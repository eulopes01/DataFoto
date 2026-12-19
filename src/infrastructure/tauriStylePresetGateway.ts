import { invoke } from "@tauri-apps/api/core";

import type { StylePresetGateway } from "../application/stylePresetService";
import type { StylePreset } from "../domain/stylePreset";

export class TauriStylePresetGateway implements StylePresetGateway {
  list(): Promise<unknown> {
    return invoke<unknown>("list_style_presets");
  }

  save(preset: StylePreset): Promise<unknown> {
    return invoke<unknown>("save_style_preset", { preset });
  }

  remove(name: string): Promise<unknown> {
    return invoke<unknown>("delete_style_preset", { name });
  }
}
