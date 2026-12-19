import { z } from "zod";

import { itemResultSchema, type ExportFormat, type ItemResult } from "../domain/photoMetadata";
import { InvalidResponseError } from "./errorCode";
import type { PhotoGateway } from "./photoGateway";

function parseOrThrow<T>(schema: z.ZodType<T>, payload: unknown): T {
  const parsed = schema.safeParse(payload);
  if (!parsed.success) throw new InvalidResponseError();
  return parsed.data;
}

/** Every answer from the native side is validated before the UI or the batch runner uses it. */
export class PhotoService {
  constructor(private readonly gateway: PhotoGateway) {}

  async readExif(fileName: string, bytes: Uint8Array): Promise<ItemResult> {
    return parseOrThrow(itemResultSchema, await this.gateway.extractExif(fileName, bytes));
  }

  async readBatchExif(index: number, fileName: string, bytes: Uint8Array): Promise<ItemResult> {
    return parseOrThrow(itemResultSchema, await this.gateway.extractExifBatchItem(index, fileName, bytes));
  }

  /** Raw pixels of a HEIC photo: width and height (little-endian u32), then RGBA bytes. */
  async decodeHeif(bytes: Uint8Array): Promise<ArrayBuffer> {
    return parseOrThrow(z.instanceof(ArrayBuffer), await this.gateway.decodeHeif(bytes));
  }

  async exportResults(format: ExportFormat): Promise<boolean> {
    return parseOrThrow(z.boolean(), await this.gateway.exportLastResults(format));
  }

  async saveStamped(fileName: string, bytes: Uint8Array): Promise<boolean> {
    return parseOrThrow(z.boolean(), await this.gateway.saveStampedImage(fileName, bytes));
  }

  async chooseOutputFolder(): Promise<boolean> {
    return parseOrThrow(z.boolean(), await this.gateway.chooseOutputFolder());
  }

  async saveStampedInFolder(fileName: string, bytes: Uint8Array): Promise<string> {
    return parseOrThrow(z.string(), await this.gateway.saveStampedImageInFolder(fileName, bytes));
  }
}
