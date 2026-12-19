import type { ItemResult } from "../domain/photoMetadata";

export type StepDirection = 1 | -1;

export interface ViewPosition {
  position: number;
  total: number;
}

function isViewable(result: ItemResult | undefined): boolean {
  return result !== undefined && result.errorCode === null;
}

/** Next photo in the given direction that can be shown. Rows with an error are skipped. */
export function findViewableIndex(results: readonly ItemResult[], from: number, direction: StepDirection): number | null {
  const start = Math.min(Math.max(from, -1), results.length);
  for (let index = start + direction; index >= 0 && index < results.length; index += direction) {
    if (isViewable(results[index])) return index;
  }
  return null;
}

export function firstViewableIndex(results: readonly ItemResult[]): number | null {
  return findViewableIndex(results, -1, 1);
}

/** "2 of 3" counts only the photos that can be shown, so skipped rows never leave a gap in the numbering. */
export function viewPosition(results: readonly ItemResult[], index: number): ViewPosition {
  const viewable = results.flatMap((result, position) => (isViewable(result) ? [position] : []));
  return { position: viewable.indexOf(index) + 1, total: viewable.length };
}
