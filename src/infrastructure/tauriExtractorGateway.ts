import { invoke } from "@tauri-apps/api/core";

import type { ExtractorGateway } from "../application/extractorGateway";
import type { ExportFormat } from "../domain/photoMetadata";

export class TauriExtractorGateway implements ExtractorGateway {
  extractFromDialog(): Promise<unknown> {
    return invoke<unknown>("extract_photos_from_dialog");
  }

  exportLastResults(format: ExportFormat): Promise<boolean> {
    return invoke<boolean>("export_last_results", { format });
  }
}
