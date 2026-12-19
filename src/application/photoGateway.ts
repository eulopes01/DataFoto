import type { ExportFormat } from "../domain/photoMetadata";

/** Port implemented by infrastructure. Results are `unknown` so the service must validate them. */
export interface PhotoGateway {
  extractExif(fileName: string, bytes: Uint8Array): Promise<unknown>;
  extractExifBatchItem(index: number, fileName: string, bytes: Uint8Array): Promise<unknown>;
  decodeHeif(bytes: Uint8Array): Promise<unknown>;
  exportLastResults(format: ExportFormat): Promise<unknown>;
  saveStampedImage(fileName: string, bytes: Uint8Array): Promise<unknown>;
  chooseOutputFolder(): Promise<unknown>;
  saveStampedImageInFolder(fileName: string, bytes: Uint8Array): Promise<unknown>;
}
