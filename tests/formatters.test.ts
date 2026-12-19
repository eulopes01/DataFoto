import { describe, expect, it } from "vitest";

import { formatAltitude, formatCamera, formatCoordinates, formatLocalDateTime } from "../src/domain/formatters";
import { completeItem } from "./fixtures";

describe("formatters", () => {
  const metadata = completeItem().metadata!;

  it("formats coordinates with six decimals", () => {
    expect(formatCoordinates(metadata.gpsPosition)).toBe("-23.550000, -46.633333");
  });

  it("shows a dash when a value is missing", () => {
    expect(formatCoordinates(null)).toBe("—");
    expect(formatAltitude(null)).toBe("—");
    expect(formatLocalDateTime(null)).toBe("—");
  });

  it("formats altitude, date and camera", () => {
    expect(formatAltitude(metadata.gpsPosition)).toBe("760.0 m");
    expect(formatLocalDateTime(metadata.capturedAtLocal)).toBe("01/05/2024 10:20:30");
    expect(formatCamera(metadata)).toBe("TestCam Model X");
  });
});
