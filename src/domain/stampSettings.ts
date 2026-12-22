export type DateFormat = "dmy" | "dmmmy" | "ymd";
export type TimeFormat = "24h" | "24hs" | "12h";
export type CoordFormat = "dec" | "dms";
export type StampPosition = "tl" | "tr" | "bl" | "br";
export type TextAlign = "auto" | "left" | "center" | "right";
export type BackgroundStyle = "shadow" | "band" | "card" | "camera";
export type FontKey = "sans" | "mono" | "classic";
export type ExportMime = "image/jpeg" | "image/png";

export interface StampSettings {
  showDate: boolean;
  showWeekday: boolean;
  showTime: boolean;
  showCoords: boolean;
  showLocation: boolean;
  /** `YYYY-MM-DD`, or empty when unknown. */
  date: string;
  /** `HH:MM` or `HH:MM:SS`, or empty when unknown. */
  time: string;
  dateFormat: DateFormat;
  timeFormat: TimeFormat;
  lat: string;
  lon: string;
  coordFormat: CoordFormat;
  location: string;
  position: StampPosition;
  align: TextAlign;
  bgStyle: BackgroundStyle;
  font: FontKey;
  color: string;
  fontSize: number;
  margin: number;
  opacity: number;
}

export interface ExportSettings {
  mime: ExportMime;
  jpegQuality: number;
  /**
   * Keeps the stamp's settings and the photo's own pixels under the stamp inside the saved file, so the stamp can be edited later.
   * Anyone with the file can recover those pixels, so it is off unless the user turns it on.
   */
  embedEditData: boolean;
}

export const DEMO_LOCATION = "Carapicuíba - SP";
export const MAX_LOCATION_CHARS = 64;

export const DEFAULT_STAMP_SETTINGS: StampSettings = {
  showDate: true,
  showWeekday: true,
  showTime: true,
  showCoords: true,
  showLocation: true,
  date: "",
  time: "",
  dateFormat: "dmy",
  timeFormat: "24hs",
  lat: "-23.5235",
  lon: "-46.8407",
  coordFormat: "dec",
  location: DEMO_LOCATION,
  position: "bl",
  align: "auto",
  bgStyle: "shadow",
  font: "sans",
  color: "#F8FAFC",
  fontSize: 100,
  margin: 3.5,
  opacity: 92,
};

export const DEFAULT_EXPORT_SETTINGS: ExportSettings = { mime: "image/jpeg", jpegQuality: 92, embedEditData: false };

export function createDefaultSettings(): StampSettings {
  return { ...DEFAULT_STAMP_SETTINGS };
}
