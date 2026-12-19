import { z } from "zod";

import { MAX_PRESET_NAME_CHARS, type StylePreset } from "../domain/stylePreset";
import { MAX_LOCATION_CHARS, type StampSettings } from "../domain/stampSettings";

const plainText = (max: number) => z.string().max(max).refine((value) => !/\p{Cc}/u.test(value));

const presetStyleSchema = z
  .object({
    showDate: z.boolean(),
    showWeekday: z.boolean(),
    showTime: z.boolean(),
    showCoords: z.boolean(),
    showLocation: z.boolean(),
    dateFormat: z.enum(["dmy", "dmmmy", "ymd"]),
    timeFormat: z.enum(["24h", "24hs", "12h"]),
    coordFormat: z.enum(["dec", "dms"]),
    location: plainText(MAX_LOCATION_CHARS),
    position: z.enum(["tl", "tr", "bl", "br"]),
    align: z.enum(["auto", "left", "center", "right"]),
    bgStyle: z.enum(["shadow", "band", "card", "camera"]),
    font: z.enum(["sans", "mono", "classic"]),
    color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
    fontSize: z.number().min(60).max(170),
    margin: z.number().min(1).max(10),
    opacity: z.number().min(35).max(100),
  })
  .strict() satisfies z.ZodType<Omit<StampSettings, "date" | "time" | "lat" | "lon">>;

export const stylePresetSchema = z
  .object({
    name: plainText(MAX_PRESET_NAME_CHARS).refine((value) => value.trim() === value && value.length > 0),
    style: presetStyleSchema,
    export: z.object({ mime: z.enum(["image/jpeg", "image/png"]), jpegQuality: z.number().min(60).max(100) }).strict(),
  })
  .strict() satisfies z.ZodType<StylePreset>;

export const stylePresetListSchema = z.array(stylePresetSchema).max(50);
