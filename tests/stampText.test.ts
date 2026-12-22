import { describe, expect, it } from "vitest";

import { createDefaultSettings, DEFAULT_STAMP_SETTINGS, type StampSettings } from "../src/domain/stampSettings";
import {
  buildStampLines, formatCoordinates, formatDateString, formatTimeString, parseCoordinate, parseDate, toDms, weekdayName,
} from "../src/domain/stampText";

function settingsWith(overrides: Partial<StampSettings>): StampSettings {
  return { ...createDefaultSettings(), date: "2024-05-01", time: "10:20:30", ...overrides };
}

describe("date and weekday", () => {
  it("accepts only real calendar dates", () => {
    expect(parseDate("2024-02-29")).not.toBeNull();
    for (const text of ["2023-02-29", "2024-13-01", "2024-5-1", "", "abc", "2024-05-01x"]) {
      expect(parseDate(text), text).toBeNull();
    }
  });

  it("names the weekday in Portuguese and leaves it empty for invalid dates", () => {
    expect(weekdayName("2024-05-01")).toBe("Quarta-feira");
    expect(weekdayName("2026-12-18")).toBe("Sexta-feira");
    expect(weekdayName("")).toBe("");
  });

  it("formats the three date styles", () => {
    expect(formatDateString(settingsWith({ dateFormat: "dmy" }))).toBe("01/05/2024");
    expect(formatDateString(settingsWith({ dateFormat: "dmmmy" }))).toBe("01 mai 2024");
    expect(formatDateString(settingsWith({ dateFormat: "ymd" }))).toBe("2024-05-01");
  });
});

describe("time", () => {
  it("formats the three time styles", () => {
    expect(formatTimeString(settingsWith({ timeFormat: "24h" }))).toBe("10:20");
    expect(formatTimeString(settingsWith({ timeFormat: "24hs" }))).toBe("10:20:30");
    expect(formatTimeString(settingsWith({ time: "00:05", timeFormat: "12h" }))).toBe("12:05 AM");
    expect(formatTimeString(settingsWith({ time: "13:07:00", timeFormat: "12h" }))).toBe("01:07 PM");
    expect(formatTimeString(settingsWith({ time: "12:00", timeFormat: "12h" }))).toBe("12:00 PM");
  });

  it("rejects impossible times", () => {
    for (const time of ["24:00", "10:61", "10:20:61", "1:2", "", "xx:yy"]) {
      expect(formatTimeString(settingsWith({ time })), time).toBe("");
    }
  });
});

describe("coordinates", () => {
  it("parses decimals with a dot or a comma and rejects garbage", () => {
    expect(parseCoordinate("-23,5235", 90)).toBe(-23.5235);
    for (const text of ["", "12abc", "NaN", "Infinity", "91", "-91"]) {
      expect(parseCoordinate(text, 90), text).toBeNull();
    }
  });

  it("formats decimal coordinates with five decimals", () => {
    expect(formatCoordinates(settingsWith({ lat: "-23.5235", lon: "-46.8407" }))).toBe("Lat: -23.523500  Lon: -46.840700");
  });

  it("formats degrees, minutes and seconds like the specification example", () => {
    const settings = settingsWith({ lat: "-23.5235", lon: "-46.8407", coordFormat: "dms" });
    expect(formatCoordinates(settings)).toBe("Lat: 23°31'24.6\"S  Lon: 46°50'26.5\"O");
  });

  it("never shows 60 seconds because of rounding", () => {
    expect(toDms(10.99999999, true)).toBe("11°00'00.0\"N");
    expect(toDms(-0.0000001, false)).toBe("0°00'00.0\"O");
  });

  it("omits coordinates when either one is invalid", () => {
    expect(formatCoordinates(settingsWith({ lat: "", lon: "-46" }))).toBe("");
    expect(formatCoordinates(settingsWith({ lat: "100", lon: "-46" }))).toBe("");
  });
});

describe("buildStampLines", () => {
  it("builds the four lines in order", () => {
    const lines = buildStampLines(settingsWith({ location: "  Carapicuíba - SP " }));
    expect(lines).toEqual(["01/05/2024  10:20:30", "Quarta-feira", "Lat: -23.523500  Lon: -46.840700", "Carapicuíba - SP"]);
  });

  it("respects the visibility toggles", () => {
    const lines = buildStampLines(settingsWith({ showWeekday: false, showCoords: false, showLocation: false, showTime: false }));
    expect(lines).toEqual(["01/05/2024"]);
  });

  it("leaves out fields without a valid value instead of inventing them", () => {
    const lines = buildStampLines(settingsWith({ date: "", time: "", lat: "", lon: "", location: "" }));
    expect(lines).toEqual([]);
  });
});

describe("default stamp format", () => {
  it("shows seconds with the time and labels the coordinates", () => {
    const settings = settingsWith({ time: "13:56:06", lat: "-20.611658", lon: "-51.610303" });
    expect(formatTimeString({ time: settings.time, timeFormat: DEFAULT_STAMP_SETTINGS.timeFormat })).toBe("13:56:06");
    expect(formatCoordinates(settings)).toBe("Lat: -20.611658  Lon: -51.610303");
  });
});
