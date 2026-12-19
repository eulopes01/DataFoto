import type { ItemResult } from "../domain/photoMetadata";
import type { StampedImage, StampFailure, StampImageFunction, BatchControl } from "./batchRunner";
import { errorCodeOf } from "./errorCode";
import { hasDate, stampFieldsFromResult } from "./exifPrefill";

/** What the runner needs from the outside world. Everything else is plain logic. */
export interface QuickStampPorts {
  readPhoto(index: number): Promise<Uint8Array>;
  readExif(fileName: string, bytes: Uint8Array): Promise<ItemResult>;
  stamp: StampImageFunction;
  savePhoto(index: number, stamped: StampedImage): Promise<unknown>;
}

export interface QuickStampReport {
  saved: number;
  /** Photos with no capture date in the EXIF. They are never stamped with a guessed date. */
  skippedWithoutDate: string[];
  failures: StampFailure[];
  wasCancelled: boolean;
}

function lastSegment(path: string): string {
  return path.split("/").pop() ?? path;
}

type Outcome = "saved" | "skipped";

async function processOne(index: number, name: string, ports: QuickStampPorts): Promise<Outcome> {
  const bytes = await ports.readPhoto(index);
  const result = await ports.readExif(lastSegment(name), bytes);
  if (result.errorCode !== null) throw { code: result.errorCode };
  const fields = stampFieldsFromResult(result);
  if (!hasDate(fields)) return "skipped";
  await ports.savePhoto(index, await ports.stamp(bytes, fields));
  return "saved";
}

/** Stamps every photo with its own EXIF data. One failing photo never stops the others. */
export async function runQuickStamp(names: readonly string[], ports: QuickStampPorts, control: BatchControl = {}): Promise<QuickStampReport> {
  const report: QuickStampReport = { saved: 0, skippedWithoutDate: [], failures: [], wasCancelled: false };
  for (const [index, name] of names.entries()) {
    if (control.isCancelled?.()) {
      report.wasCancelled = true;
      break;
    }
    try {
      if ((await processOne(index, name, ports)) === "saved") report.saved += 1;
      else report.skippedWithoutDate.push(name);
    } catch (error) {
      report.failures.push({ fileName: name, code: errorCodeOf(error) });
    }
    control.onProgress?.({ done: index + 1, total: names.length });
  }
  return report;
}
