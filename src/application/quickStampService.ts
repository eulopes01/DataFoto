import { z } from "zod";

import { MAX_QUICK_PHOTOS } from "../domain/limits";
import { InvalidResponseError } from "./errorCode";

/** Port implemented by infrastructure. Photos are named by their number in the scan, never by a path. */
export interface QuickStampGateway {
  chooseSourceFolder(): Promise<unknown>;
  chooseOutputFolder(): Promise<unknown>;
  readPhoto(index: number): Promise<unknown>;
  savePhoto(index: number, image: Uint8Array, payload: Uint8Array | null): Promise<unknown>;
}

const scanSchema = z.object({ names: z.array(z.string().max(1024)).min(1).max(MAX_QUICK_PHOTOS) }).nullable();

function parseOrThrow<T>(schema: z.ZodType<T>, answer: unknown): T {
  const parsed = schema.safeParse(answer);
  if (!parsed.success) throw new InvalidResponseError();
  return parsed.data;
}

export class QuickStampService {
  constructor(private readonly gateway: QuickStampGateway) {}

  /** The photo names (relative to the chosen folder), or `null` if the user cancelled. */
  async chooseSourceFolder(): Promise<string[] | null> {
    return parseOrThrow(scanSchema, await this.gateway.chooseSourceFolder())?.names ?? null;
  }

  async chooseOutputFolder(): Promise<boolean> {
    return parseOrThrow(z.boolean(), await this.gateway.chooseOutputFolder());
  }

  async readPhoto(index: number): Promise<Uint8Array> {
    return new Uint8Array(parseOrThrow(z.instanceof(ArrayBuffer), await this.gateway.readPhoto(index)));
  }

  async savePhoto(index: number, image: Uint8Array, payload: Uint8Array | null): Promise<string> {
    return parseOrThrow(z.string(), await this.gateway.savePhoto(index, image, payload));
  }
}
