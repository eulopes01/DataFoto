import type { ItemResult } from "../domain/photoMetadata";

export interface BatchSummary {
  total: number;
  withDate: number;
  withGps: number;
  failed: number;
}

export function summarizeResults(results: readonly ItemResult[]): BatchSummary {
  return {
    total: results.length,
    withDate: results.filter((item) => item.metadata?.capturedAtLocal != null).length,
    withGps: results.filter((item) => item.metadata?.gpsPosition != null).length,
    failed: results.filter((item) => item.errorCode !== null).length,
  };
}
