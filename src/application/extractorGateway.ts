import type { ExportFormat } from "../domain/photoMetadata";

/** Port implemented by infrastructure. `unknown` forces the service to validate the payload. */
export interface ExtractorGateway {
  extractFromDialog(): Promise<unknown>;
  exportLastResults(format: ExportFormat): Promise<boolean>;
}
