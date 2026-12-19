import type { PhotoMetadata } from "./photoMetadata";

const COORDINATE_DECIMALS = 6;

export function formatCoordinates(gpsPosition: PhotoMetadata["gpsPosition"]): string {
  if (gpsPosition === null) return "—";
  const { latitude, longitude } = gpsPosition.value;
  return `${latitude.toFixed(COORDINATE_DECIMALS)}, ${longitude.toFixed(COORDINATE_DECIMALS)}`;
}

export function formatAltitude(gpsPosition: PhotoMetadata["gpsPosition"]): string {
  const altitude = gpsPosition?.value.altitudeMeters;
  return altitude === null || altitude === undefined ? "—" : `${altitude.toFixed(1)} m`;
}

export function formatLocalDateTime(field: PhotoMetadata["capturedAtLocal"]): string {
  if (field === null) return "—";
  const [date = "", time = ""] = field.value.split("T");
  return `${date.split("-").reverse().join("/")} ${time}`.trim();
}

export function formatText(field: { value: string } | null): string {
  return field === null ? "—" : field.value;
}

export function formatCamera(metadata: PhotoMetadata): string {
  const parts = [metadata.cameraMake?.value, metadata.cameraModel?.value].filter(Boolean);
  return parts.length === 0 ? "—" : parts.join(" ");
}
