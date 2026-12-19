import { z } from "zod";

import { MAX_PIXELS } from "../domain/limits";
import type { StampSettings } from "../domain/stampSettings";
import { MAX_LOCATION_CHARS } from "../domain/stampSettings";

export const STAMP_FORMAT_VERSION = 1;
const MAX_ENVELOPE_BYTES = 16 * 1024;
const LENGTH_PREFIX_BYTES = 4;
const MAX_SIDE = 65_535;

const text = (maxChars: number): z.ZodString => z.string().max(maxChars);

/** A stamp read from a file is untrusted: every field is checked, nothing unknown is accepted. */
export const stampSettingsSchema = z
  .object({
    showDate: z.boolean(),
    showWeekday: z.boolean(),
    showTime: z.boolean(),
    showCoords: z.boolean(),
    showLocation: z.boolean(),
    date: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/),
    time: z.string().regex(/^(\d{2}:\d{2}(:\d{2})?)?$/),
    dateFormat: z.enum(["dmy", "dmmmy", "ymd"]),
    timeFormat: z.enum(["24h", "24hs", "12h"]),
    lat: text(32),
    lon: text(32),
    coordFormat: z.enum(["dec", "dms"]),
    location: text(MAX_LOCATION_CHARS),
    position: z.enum(["tl", "tr", "bl", "br"]),
    align: z.enum(["auto", "left", "center", "right"]),
    bgStyle: z.enum(["shadow", "band", "card", "camera"]),
    font: z.enum(["sans", "mono", "classic"]),
    color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
    fontSize: z.number().min(60).max(170),
    margin: z.number().min(1).max(10),
    opacity: z.number().min(35).max(100),
  })
  .strict() satisfies z.ZodType<StampSettings>;

const side = z.number().int().positive().max(MAX_SIDE);
const offset = z.number().int().min(0).max(MAX_SIDE);

export const stampEnvelopeSchema = z
  .object({
    version: z.literal(STAMP_FORMAT_VERSION),
    imageWidth: side,
    imageHeight: side,
    region: z.object({ x: offset, y: offset, width: side, height: side }).strict(),
    patchMime: z.enum(["image/jpeg", "image/png"]),
    settings: stampSettingsSchema,
  })
  .strict()
  .refine((envelope) => envelope.imageWidth * envelope.imageHeight <= MAX_PIXELS)
  .refine(({ region, imageWidth, imageHeight }) => region.x + region.width <= imageWidth && region.y + region.height <= imageHeight);

export type StampEnvelope = z.infer<typeof stampEnvelopeSchema>;

export interface StampPayload {
  envelope: StampEnvelope;
  /** The photo's own pixels under the stamp, as a JPEG or PNG of exactly the region's size. */
  patch: Uint8Array;
}

/** Layout: JSON length as little-endian `u32`, the JSON, then the covered-area image. The native side checks the same layout. */
export function encodePayload(envelope: StampEnvelope, patch: Uint8Array): Uint8Array {
  const json = new TextEncoder().encode(JSON.stringify(stampEnvelopeSchema.parse(envelope)));
  const bytes = new Uint8Array(LENGTH_PREFIX_BYTES + json.length + patch.length);
  new DataView(bytes.buffer).setUint32(0, json.length, true);
  bytes.set(json, LENGTH_PREFIX_BYTES);
  bytes.set(patch, LENGTH_PREFIX_BYTES + json.length);
  return bytes;
}

export function decodePayload(bytes: Uint8Array): StampPayload {
  if (bytes.length <= LENGTH_PREFIX_BYTES) throw { code: "invalid-stamp-data" };
  const jsonLength = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0, true);
  const jsonEnd = LENGTH_PREFIX_BYTES + jsonLength;
  if (jsonLength > MAX_ENVELOPE_BYTES || jsonEnd >= bytes.length) throw { code: "invalid-stamp-data" };
  const parsed = stampEnvelopeSchema.safeParse(parseJson(bytes.subarray(LENGTH_PREFIX_BYTES, jsonEnd)));
  if (!parsed.success) throw { code: "invalid-stamp-data" };
  return { envelope: parsed.data, patch: bytes.subarray(jsonEnd) };
}

function parseJson(bytes: Uint8Array): unknown {
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    throw { code: "invalid-stamp-data" };
  }
}
