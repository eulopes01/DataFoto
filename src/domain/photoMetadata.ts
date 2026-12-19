import { z } from "zod";

import { MAX_BATCH_FILES } from "./limits";

const fieldSourceSchema = z.enum(["exif", "ocr"]);

const sourcedText = z.strictObject({ value: z.string(), source: fieldSourceSchema });

const gpsPositionSchema = z.strictObject({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  altitudeMeters: z.number().nullable(),
});

const warningSchema = z.enum([
  "no-exif-data",
  "missing-date",
  "missing-gps",
  "timezone-unknown",
  "invalid-gps",
  "invalid-date",
  "date-gps-mismatch",
]);

const photoMetadataSchema = z.strictObject({
  capturedAtLocal: sourcedText.nullable(),
  utcOffset: sourcedText.nullable(),
  gpsTimestampUtc: sourcedText.nullable(),
  gpsPosition: z.strictObject({ value: gpsPositionSchema, source: fieldSourceSchema }).nullable(),
  cameraMake: sourcedText.nullable(),
  cameraModel: sourcedText.nullable(),
});

export const itemResultSchema = z.strictObject({
  fileName: z.string(),
  errorCode: z.string().nullable(),
  metadata: photoMetadataSchema.nullable(),
  warnings: z.array(warningSchema),
});

export const itemResultListSchema = z.array(itemResultSchema).max(MAX_BATCH_FILES);

export type ItemResult = z.infer<typeof itemResultSchema>;
export type PhotoMetadata = z.infer<typeof photoMetadataSchema>;
export type WarningCode = z.infer<typeof warningSchema>;
export type ExportFormat = "csv" | "json";
