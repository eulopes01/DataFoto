import { describe, expect, it } from "vitest";

import { findViewableIndex, firstViewableIndex, viewPosition } from "../src/application/batchNavigation";
import { completeItem, failedItem } from "./fixtures";

const results = [failedItem("not-an-image"), completeItem(), failedItem("file-too-large"), completeItem(), completeItem()];

describe("batch navigation", () => {
  it("starts at the first photo that can be shown", () => {
    expect(firstViewableIndex(results)).toBe(1);
  });

  it("skips rows with an error in both directions", () => {
    expect(findViewableIndex(results, 1, 1)).toBe(3);
    expect(findViewableIndex(results, 3, -1)).toBe(1);
  });

  it("stops at both ends instead of wrapping around", () => {
    expect(findViewableIndex(results, 4, 1)).toBeNull();
    expect(findViewableIndex(results, 1, -1)).toBeNull();
  });

  it("returns nothing when no photo can be shown or the list is empty", () => {
    expect(firstViewableIndex([failedItem("not-an-image")])).toBeNull();
    expect(firstViewableIndex([])).toBeNull();
  });

  it("numbers only the photos that can be shown", () => {
    expect(viewPosition(results, 1)).toEqual({ position: 1, total: 3 });
    expect(viewPosition(results, 4)).toEqual({ position: 3, total: 3 });
  });

  it("handles an out-of-range start without crashing", () => {
    expect(findViewableIndex(results, 99, -1)).toBe(4);
    expect(findViewableIndex(results, -99, 1)).toBe(1);
  });
});
