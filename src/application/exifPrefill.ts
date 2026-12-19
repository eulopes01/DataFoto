import type { ItemResult } from "../domain/photoMetadata";
import type { StampSettings } from "../domain/stampSettings";
import { DEMO_LOCATION } from "../domain/stampSettings";

/** The four stamp values that can come from a photo's EXIF. Empty text means "not in the photo". */
export interface ExifStampFields {
  date: string;
  time: string;
  lat: string;
  lon: string;
}

export type DataOrigin = "exif" | "exif-edited" | "manual" | "restored-stamp";

const LOCAL_DATE_TIME = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})$/;
const COORDINATE_DECIMALS = 5;

export function stampFieldsFromResult(result: ItemResult): ExifStampFields {
  const metadata = result.metadata;
  const dateMatch = LOCAL_DATE_TIME.exec(metadata?.capturedAtLocal?.value ?? "");
  const position = metadata?.gpsPosition?.value;
  return {
    date: dateMatch?.[1] ?? "",
    time: dateMatch?.[2] ?? "",
    lat: position ? position.latitude.toFixed(COORDINATE_DECIMALS) : "",
    lon: position ? position.longitude.toFixed(COORDINATE_DECIMALS) : "",
  };
}

export function hasDate(fields: ExifStampFields): boolean {
  return fields.date !== "";
}

export function hasGps(fields: ExifStampFields): boolean {
  return fields.lat !== "" && fields.lon !== "";
}

/**
 * Coordinates always belong to the photo, so they are replaced (or cleared). Date and time are kept
 * when the photo has none and `keepDateTimeIfMissing` is set (single-photo editing). The demo place
 * name is dropped, so a real photo is never stamped with the sample location by accident.
 */
export function applyExifFields(settings: StampSettings, fields: ExifStampFields, keepDateTimeIfMissing: boolean): StampSettings {
  const keepDateTime = keepDateTimeIfMissing && !hasDate(fields);
  return {
    ...settings,
    date: keepDateTime ? settings.date : fields.date,
    time: keepDateTime ? settings.time : fields.time,
    lat: fields.lat,
    lon: fields.lon,
    location: settings.location === DEMO_LOCATION ? "" : settings.location,
  };
}

/** Tells the user whether what will be stamped still matches the photo's EXIF. */
export function describeDataOrigin(settings: StampSettings, exif: ExifStampFields | null, isRestoredStamp = false): DataOrigin {
  if (isRestoredStamp) return "restored-stamp";
  if (exif === null || (!hasDate(exif) && !hasGps(exif))) return "manual";
  const isSame = settings.date === exif.date && settings.time === exif.time && settings.lat === exif.lat && settings.lon === exif.lon;
  return isSame ? "exif" : "exif-edited";
}
