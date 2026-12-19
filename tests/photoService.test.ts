import { describe, expect, it } from "vitest";

import { InvalidResponseError } from "../src/application/errorCode";
import type { PhotoGateway } from "../src/application/photoGateway";
import { PhotoService } from "../src/application/photoService";
import { completeItem } from "./fixtures";

function serviceReturning(payload: unknown): PhotoService {
  const gateway: PhotoGateway = {
    extractExif: async () => payload,
    extractExifBatchItem: async () => payload,
    decodeHeif: async () => payload,
    readStampPayload: async () => payload,
    exportLastResults: async () => payload,
    saveStampedImage: async () => payload,
    chooseOutputFolder: async () => payload,
    saveStampedImageInFolder: async () => payload,
  };
  return new PhotoService(gateway);
}

describe("PhotoService validation", () => {
  it("accepts a valid result", async () => {
    await expect(serviceReturning(completeItem()).readExif("a.jpg", new Uint8Array(1))).resolves.toMatchObject({ fileName: "photo.jpg" });
  });

  it("rejects unknown keys and out-of-range coordinates", async () => {
    const withExtra = { ...completeItem(), injected: "<script>" };
    await expect(serviceReturning(withExtra).readExif("a", new Uint8Array(1))).rejects.toBeInstanceOf(InvalidResponseError);
    const outOfRange = completeItem();
    outOfRange.metadata!.gpsPosition!.value.latitude = 123;
    await expect(serviceReturning(outOfRange).readBatchExif(0, "a", new Uint8Array(1))).rejects.toBeInstanceOf(InvalidResponseError);
  });

  it("rejects answers of the wrong type", async () => {
    await expect(serviceReturning("yes").exportResults("csv")).rejects.toBeInstanceOf(InvalidResponseError);
    await expect(serviceReturning(1).saveStamped("a", new Uint8Array(1), null)).rejects.toBeInstanceOf(InvalidResponseError);
    await expect(serviceReturning({}).saveStampedInFolder("a", new Uint8Array(1), null)).rejects.toBeInstanceOf(InvalidResponseError);
  });

  it("passes valid booleans and strings through", async () => {
    await expect(serviceReturning(true).chooseOutputFolder()).resolves.toBe(true);
    await expect(serviceReturning("a-geostamp.jpg").saveStampedInFolder("a", new Uint8Array(1), null)).resolves.toBe("a-geostamp.jpg");
  });

  it("accepts raw pixels only as binary data", async () => {
    await expect(serviceReturning(new ArrayBuffer(8)).decodeHeif(new Uint8Array(1))).resolves.toBeInstanceOf(ArrayBuffer);
    await expect(serviceReturning([1, 2, 3]).decodeHeif(new Uint8Array(1))).rejects.toBeInstanceOf(InvalidResponseError);
    await expect(serviceReturning("AAAA").decodeHeif(new Uint8Array(1))).rejects.toBeInstanceOf(InvalidResponseError);
  });

  it("reads no stamp when the answer is empty, damaged or not binary", async () => {
    await expect(serviceReturning(new ArrayBuffer(0)).readStamp(new Uint8Array(1))).resolves.toBeNull();
    await expect(serviceReturning(new Uint8Array([1, 2, 3, 4, 5, 6]).buffer).readStamp(new Uint8Array(1))).resolves.toBeNull();
    await expect(serviceReturning("stamp").readStamp(new Uint8Array(1))).rejects.toBeInstanceOf(InvalidResponseError);
  });
});
