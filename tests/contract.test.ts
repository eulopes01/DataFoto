import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { itemResultListSchema } from "../src/domain/photoMetadata";

const contract: unknown = JSON.parse(readFileSync(resolve(process.cwd(), "contracts/item-results.json"), "utf8"));

describe("Rust ↔ TypeScript contract", () => {
  it("accepts exactly what the Rust core serializes", () => {
    const parsed = itemResultListSchema.safeParse(contract);
    expect(parsed.success, parsed.success ? "" : parsed.error.message).toBe(true);
  });

  it("covers success, no-EXIF and failure cases", () => {
    const items = itemResultListSchema.parse(contract);
    expect(items[0]?.metadata?.gpsPosition?.source).toBe("exif");
    expect(items[1]?.warnings).toContain("no-exif-data");
    expect(items[2]?.errorCode).toBe("unsupported-format");
  });
});
