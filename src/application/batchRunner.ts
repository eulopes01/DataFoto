import { MAX_BATCH_FILES } from "../domain/limits";
import type { ItemResult } from "../domain/photoMetadata";
import { errorCodeOf } from "./errorCode";
import { stampFieldsFromResult, type ExifStampFields } from "./exifPrefill";
import type { PhotoService } from "./photoService";

/** A photo chosen by the user. `readBytes` returns at most one byte more than the size limit. */
export interface BatchFile {
  name: string;
  readBytes(): Promise<Uint8Array>;
}

export interface BatchProgress {
  done: number;
  total: number;
}

export interface BatchControl {
  onProgress?: (progress: BatchProgress) => void;
  isCancelled?: () => boolean;
}

export interface StampFailure {
  fileName: string;
  code: string;
}

export interface StampBatchReport {
  saved: number;
  failures: StampFailure[];
  wasCancelled: boolean;
}

/** A finished image and, when something is stamped, the hidden data that lets the stamp be edited later. */
export interface StampedImage {
  image: Uint8Array;
  payload: Uint8Array | null;
}

export type StampImageFunction = (bytes: Uint8Array, fields: ExifStampFields) => Promise<StampedImage>;

async function readOrEmpty(file: BatchFile): Promise<Uint8Array> {
  try {
    return await file.readBytes();
  } catch {
    // An empty body makes the native side record a failed row, which keeps the row indexes in order.
    return new Uint8Array(0);
  }
}

export async function extractBatch(files: readonly BatchFile[], service: PhotoService, control: BatchControl = {}): Promise<ItemResult[]> {
  if (files.length > MAX_BATCH_FILES) throw { code: "batch-too-large" };
  const results: ItemResult[] = [];
  for (const [index, file] of files.entries()) {
    if (control.isCancelled?.()) break;
    results.push(await service.readBatchExif(index, file.name, await readOrEmpty(file)));
    control.onProgress?.({ done: index + 1, total: files.length });
  }
  return results;
}

async function stampOne(file: BatchFile, result: ItemResult, service: PhotoService, stampImage: StampImageFunction): Promise<void> {
  if (result.errorCode !== null) throw { code: result.errorCode };
  const stamped = await stampImage(await file.readBytes(), stampFieldsFromResult(result));
  await service.saveStampedInFolder(file.name, stamped.image, stamped.payload);
}

/** Stamps each photo with its own EXIF data. One failing photo never stops the others. */
export async function stampBatch(
  files: readonly BatchFile[],
  results: readonly ItemResult[],
  service: PhotoService,
  stampImage: StampImageFunction,
  control: BatchControl = {},
): Promise<StampBatchReport> {
  const report: StampBatchReport = { saved: 0, failures: [], wasCancelled: false };
  for (const [index, file] of files.entries()) {
    const result = results[index];
    if (result === undefined) break;
    if (control.isCancelled?.()) {
      report.wasCancelled = true;
      break;
    }
    try {
      await stampOne(file, result, service, stampImage);
      report.saved += 1;
    } catch (error) {
      report.failures.push({ fileName: file.name, code: errorCodeOf(error) });
    }
    control.onProgress?.({ done: index + 1, total: files.length });
  }
  return report;
}
