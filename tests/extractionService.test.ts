import { describe, expect, it } from "vitest";

import { ExtractionService, InvalidResponseError } from "../src/application/extractionService";
import type { ExtractorGateway } from "../src/application/extractorGateway";
import { completeItem, failedItem } from "./fixtures";

function serviceReturning(payload: unknown): ExtractionService {
  const gateway: ExtractorGateway = {
    extractFromDialog: async () => payload,
    exportLastResults: async () => true,
  };
  return new ExtractionService(gateway);
}

describe("ExtractionService", () => {
  it("summarizes valid results", async () => {
    const payload = [completeItem(), failedItem("unsupported-format")];
    const summary = await serviceReturning(payload).pickAndExtract();
    expect(summary).toMatchObject({ total: 2, withGps: 1, withDate: 1, failed: 1 });
  });

  it("accepts an empty selection", async () => {
    const summary = await serviceReturning([]).pickAndExtract();
    expect(summary.total).toBe(0);
  });

  it("rejects payloads with unknown keys", async () => {
    const payload = [{ ...completeItem(), injected: "<script>" }];
    await expect(serviceReturning(payload).pickAndExtract()).rejects.toBeInstanceOf(InvalidResponseError);
  });

  it("rejects out-of-range coordinates", async () => {
    const item = completeItem();
    item.metadata!.gpsPosition!.value.latitude = 123;
    await expect(serviceReturning([item]).pickAndExtract()).rejects.toBeInstanceOf(InvalidResponseError);
  });

  it("rejects non-array payloads and unknown sources", async () => {
    await expect(serviceReturning({}).pickAndExtract()).rejects.toBeInstanceOf(InvalidResponseError);
    const item = completeItem();
    item.metadata!.cameraMake = { value: "x", source: "web" as never };
    await expect(serviceReturning([item]).pickAndExtract()).rejects.toBeInstanceOf(InvalidResponseError);
  });

  it("rejects batches above the limit", async () => {
    const payload = Array.from({ length: 201 }, () => completeItem());
    await expect(serviceReturning(payload).pickAndExtract()).rejects.toBeInstanceOf(InvalidResponseError);
  });

  it("forwards export requests to the gateway", async () => {
    await expect(serviceReturning([]).exportResults("csv")).resolves.toBe(true);
  });
});
