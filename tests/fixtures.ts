import type { ItemResult } from "../src/domain/photoMetadata";

export function completeItem(overrides: Partial<ItemResult> = {}): ItemResult {
  return {
    fileName: "photo.jpg",
    errorCode: null,
    warnings: [],
    metadata: {
      capturedAtLocal: { value: "2024-05-01T10:20:30", source: "exif" },
      utcOffset: { value: "-03:00", source: "exif" },
      gpsTimestampUtc: { value: "2024-05-01T13:20:30Z", source: "exif" },
      gpsPosition: { value: { latitude: -23.55, longitude: -46.633333, altitudeMeters: 760 }, source: "exif" },
      cameraMake: { value: "TestCam", source: "exif" },
      cameraModel: { value: "Model X", source: "exif" },
    },
    ...overrides,
  };
}

export function failedItem(errorCode: string): ItemResult {
  return { fileName: "bad.jpg", errorCode, metadata: null, warnings: [] };
}
