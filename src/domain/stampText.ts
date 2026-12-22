import type { StampSettings } from "./stampSettings";

const MONTHS_PT = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const WEEKDAYS_PT = ["Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"];

interface DateParts {
  year: number;
  month: number;
  day: number;
}

export function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/** Accepts only a real calendar date written as `YYYY-MM-DD`. */
export function parseDate(text: string): DateParts | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (match === null) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const check = new Date(Date.UTC(year, month - 1, day));
  const isReal = check.getUTCFullYear() === year && check.getUTCMonth() === month - 1 && check.getUTCDate() === day;
  return isReal ? { year, month, day } : null;
}

function parseTime(text: string): { hours: number; minutes: string; seconds: string } | null {
  const match = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(text);
  if (match === null) return null;
  const [hours, minutes, seconds] = [Number(match[1]), Number(match[2]), Number(match[3] ?? "0")];
  if (hours > 23 || minutes > 59 || seconds > 59) return null;
  return { hours, minutes: pad(minutes), seconds: pad(seconds) };
}

export function weekdayName(dateText: string): string {
  const parts = parseDate(dateText);
  if (parts === null) return "";
  return WEEKDAYS_PT[new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay()] ?? "";
}

export function formatDateString(settings: Pick<StampSettings, "date" | "dateFormat">): string {
  const parts = parseDate(settings.date);
  if (parts === null) return "";
  const [year, month, day] = [String(parts.year), pad(parts.month), pad(parts.day)];
  if (settings.dateFormat === "ymd") return `${year}-${month}-${day}`;
  if (settings.dateFormat === "dmmmy") return `${day} ${MONTHS_PT[parts.month - 1] ?? month} ${year}`;
  return `${day}/${month}/${year}`;
}

export function formatTimeString(settings: Pick<StampSettings, "time" | "timeFormat">): string {
  const parts = parseTime(settings.time);
  if (parts === null) return "";
  if (settings.timeFormat === "24hs") return `${pad(parts.hours)}:${parts.minutes}:${parts.seconds}`;
  if (settings.timeFormat === "12h") {
    const hour12 = parts.hours % 12 === 0 ? 12 : parts.hours % 12;
    return `${pad(hour12)}:${parts.minutes} ${parts.hours >= 12 ? "PM" : "AM"}`;
  }
  return `${pad(parts.hours)}:${parts.minutes}`;
}

/** Strict number parsing: `12abc` or an empty field is not a coordinate. */
export function parseCoordinate(text: string, limit: number): number | null {
  const normalized = text.trim().replace(",", ".");
  if (normalized === "") return null;
  const value = Number(normalized);
  return Number.isFinite(value) && Math.abs(value) <= limit ? value : null;
}

/** Degrees, minutes and seconds. Rounds to tenths of a second first, so seconds never show `60.0`. */
export function toDms(value: number, isLatitude: boolean): string {
  const direction = isLatitude ? (value >= 0 ? "N" : "S") : value >= 0 ? "L" : "O";
  const tenths = Math.round(Math.abs(value) * 3600 * 10);
  const degrees = Math.floor(tenths / 36000);
  const minutes = Math.floor((tenths % 36000) / 600);
  const seconds = ((tenths % 600) / 10).toFixed(1).padStart(4, "0");
  return `${degrees}°${pad(minutes)}'${seconds}"${direction}`;
}

export function formatCoordinates(settings: Pick<StampSettings, "lat" | "lon" | "coordFormat">): string {
  const latitude = parseCoordinate(settings.lat, 90);
  const longitude = parseCoordinate(settings.lon, 180);
  if (latitude === null || longitude === null) return "";
  if (settings.coordFormat === "dms") return `Lat: ${toDms(latitude, true)}  Lon: ${toDms(longitude, false)}`;
  return `Lat: ${latitude.toFixed(6)}  Lon: ${longitude.toFixed(6)}`;
}

function dateAndTimeLine(settings: StampSettings): string {
  const parts = [settings.showDate ? formatDateString(settings) : "", settings.showTime ? formatTimeString(settings) : ""];
  return parts.filter((part) => part !== "").join("  ");
}

/** The text lines of the stamp, in order. A field with no valid value is left out, never invented. */
export function buildStampLines(settings: StampSettings): string[] {
  const candidates = [
    dateAndTimeLine(settings),
    settings.showWeekday ? weekdayName(settings.date) : "",
    settings.showCoords ? formatCoordinates(settings) : "",
    settings.showLocation ? settings.location.trim() : "",
  ];
  return candidates.filter((line) => line !== "");
}
