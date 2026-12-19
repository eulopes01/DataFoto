import { itemResultListSchema, type ExportFormat, type ItemResult } from "../domain/photoMetadata";
import type { ExtractorGateway } from "./extractorGateway";

export interface ExtractionSummary {
  results: ItemResult[];
  total: number;
  withGps: number;
  withDate: number;
  failed: number;
}

export class InvalidResponseError extends Error {
  readonly code = "invalid-response";
}

export class ExtractionService {
  constructor(private readonly gateway: ExtractorGateway) {}

  async pickAndExtract(): Promise<ExtractionSummary> {
    const payload = await this.gateway.extractFromDialog();
    const parsed = itemResultListSchema.safeParse(payload);
    if (!parsed.success) throw new InvalidResponseError();
    return summarize(parsed.data);
  }

  exportResults(format: ExportFormat): Promise<boolean> {
    return this.gateway.exportLastResults(format);
  }
}

export function summarize(results: ItemResult[]): ExtractionSummary {
  return {
    results,
    total: results.length,
    withGps: results.filter((item) => item.metadata?.gpsPosition != null).length,
    withDate: results.filter((item) => item.metadata?.capturedAtLocal != null).length,
    failed: results.filter((item) => item.errorCode !== null).length,
  };
}
