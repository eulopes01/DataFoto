import type { PhotoGateway } from "../src/application/photoGateway";
import type { ItemResult } from "../src/domain/photoMetadata";

export interface FakeGatewayOptions {
  results?: Record<string, ItemResult>;
  failSaveFor?: string[];
}

/** In-memory stand-in for the native side. Records what was sent to it. */
export class FakeGateway implements PhotoGateway {
  readonly savedNames: string[] = [];
  readonly batchCalls: { index: number; fileName: string; size: number }[] = [];
  constructor(private readonly options: FakeGatewayOptions = {}) {}

  private resultFor(fileName: string, size: number): ItemResult {
    if (size === 0) return { fileName, errorCode: "file-empty", metadata: null, warnings: [] };
    return this.options.results?.[fileName] ?? { fileName, errorCode: null, warnings: [], metadata: null };
  }

  async extractExif(fileName: string, bytes: Uint8Array): Promise<unknown> {
    return this.resultFor(fileName, bytes.length);
  }

  async extractExifBatchItem(index: number, fileName: string, bytes: Uint8Array): Promise<unknown> {
    this.batchCalls.push({ index, fileName, size: bytes.length });
    return this.resultFor(fileName, bytes.length);
  }

  async readStampPayload(): Promise<unknown> {
    return new ArrayBuffer(0);
  }

  async decodeHeif(): Promise<unknown> {
    return new ArrayBuffer(0);
  }

  async exportLastResults(): Promise<unknown> {
    return true;
  }

  async saveStampedImage(): Promise<unknown> {
    return true;
  }

  async chooseOutputFolder(): Promise<unknown> {
    return true;
  }

  async saveStampedImageInFolder(fileName: string): Promise<unknown> {
    if (this.options.failSaveFor?.includes(fileName)) throw { code: "export-failed" };
    this.savedNames.push(fileName);
    return fileName;
  }
}
