import { describe, expect, it } from "vitest";

import { extractBatch, stampBatch, type BatchFile } from "../src/application/batchRunner";
import { PhotoService } from "../src/application/photoService";
import { completeItem } from "./fixtures";
import { FakeGateway } from "./fakes";

function file(name: string, size = 10, fails = false): BatchFile {
  return {
    name,
    readBytes: async () => {
      if (fails) throw new Error("C:\\secret\\path");
      return new Uint8Array(size);
    },
  };
}

function serviceWith(gateway: FakeGateway): PhotoService {
  return new PhotoService(gateway);
}

describe("extractBatch", () => {
  it("sends one indexed call per file, in order", async () => {
    const gateway = new FakeGateway();
    await extractBatch([file("a.jpg"), file("b.jpg")], serviceWith(gateway));
    expect(gateway.batchCalls.map((call) => [call.index, call.fileName])).toEqual([[0, "a.jpg"], [1, "b.jpg"]]);
  });

  it("keeps the row order when a file cannot be read", async () => {
    const gateway = new FakeGateway();
    const results = await extractBatch([file("a.jpg"), file("gone.jpg", 10, true), file("c.jpg")], serviceWith(gateway));
    expect(results.map((item) => item.errorCode)).toEqual([null, "file-empty", null]);
    expect(gateway.batchCalls.map((call) => call.index)).toEqual([0, 1, 2]);
  });

  it("rejects more than 200 photos and reports progress", async () => {
    const tooMany = Array.from({ length: 201 }, (_, index) => file(`p${index}.jpg`));
    await expect(extractBatch(tooMany, serviceWith(new FakeGateway()))).rejects.toMatchObject({ code: "batch-too-large" });
    const steps: number[] = [];
    await extractBatch([file("a.jpg"), file("b.jpg")], serviceWith(new FakeGateway()), { onProgress: (progress) => steps.push(progress.done) });
    expect(steps).toEqual([1, 2]);
  });

  it("stops when cancelled", async () => {
    let calls = 0;
    const control = { isCancelled: () => calls++ >= 1 };
    const results = await extractBatch([file("a.jpg"), file("b.jpg"), file("c.jpg")], serviceWith(new FakeGateway()), control);
    expect(results).toHaveLength(1);
  });
});

describe("stampBatch", () => {
  const goodResult = (name: string) => completeItem({ fileName: name });

  it("stamps each photo with its own EXIF fields and saves it", async () => {
    const gateway = new FakeGateway();
    const used: string[] = [];
    const stampImage = async (_bytes: Uint8Array, fields: { date: string }) => {
      used.push(fields.date);
      return { image: new Uint8Array([1]), payload: null };
    };
    const files = [file("a.jpg"), file("b.jpg")];
    const report = await stampBatch(files, [goodResult("a.jpg"), goodResult("b.jpg")], serviceWith(gateway), stampImage);
    expect(report).toMatchObject({ saved: 2, failures: [], wasCancelled: false });
    expect(used).toEqual(["2024-05-01", "2024-05-01"]);
    expect(gateway.savedNames).toEqual(["a.jpg", "b.jpg"]);
  });

  it("isolates failures and reports only error codes", async () => {
    const gateway = new FakeGateway({ failSaveFor: ["c.jpg"] });
    const stampImage = async (bytes: Uint8Array) => {
      if (bytes.length === 99) throw new Error("C:\\secret\\decode failure");
      return { image: new Uint8Array([1]), payload: null };
    };
    const files = [file("a.jpg"), file("b.jpg", 99), file("c.jpg"), file("d.jpg")];
    const results = [goodResult("a.jpg"), goodResult("b.jpg"), goodResult("c.jpg"), { ...goodResult("d.jpg"), errorCode: "unsupported-format", metadata: null }];
    const report = await stampBatch(files, results, serviceWith(gateway), stampImage);
    expect(report.saved).toBe(1);
    expect(report.failures).toEqual([
      { fileName: "b.jpg", code: "unexpected-error" },
      { fileName: "c.jpg", code: "export-failed" },
      { fileName: "d.jpg", code: "unsupported-format" },
    ]);
  });

  it("can be cancelled between photos", async () => {
    let checks = 0;
    const control = { isCancelled: () => checks++ >= 1 };
    const files = [file("a.jpg"), file("b.jpg")];
    const report = await stampBatch(files, [goodResult("a.jpg"), goodResult("b.jpg")], serviceWith(new FakeGateway()), async () => ({ image: new Uint8Array([1]), payload: null }), control);
    expect(report).toMatchObject({ saved: 1, wasCancelled: true });
  });
});
