import { InvalidResponseError } from "./errorCode";
import { stylePresetListSchema, stylePresetSchema } from "./stylePresetSchema";
import type { StylePreset } from "../domain/stylePreset";

/** Port implemented by infrastructure. Answers are `unknown` so the service must validate them. */
export interface StylePresetGateway {
  list(): Promise<unknown>;
  save(preset: StylePreset): Promise<unknown>;
  remove(name: string): Promise<unknown>;
}

function parseList(answer: unknown): StylePreset[] {
  const parsed = stylePresetListSchema.safeParse(answer);
  if (!parsed.success) throw new InvalidResponseError();
  return parsed.data;
}

export class StylePresetService {
  constructor(private readonly gateway: StylePresetGateway) {}

  async list(): Promise<StylePreset[]> {
    return parseList(await this.gateway.list());
  }

  /** Checks the style before sending it, so a mistake shows up here and not as a generic native error. */
  async save(preset: StylePreset): Promise<StylePreset[]> {
    const checked = stylePresetSchema.safeParse(preset);
    if (!checked.success) throw { code: "invalid-preset" };
    return parseList(await this.gateway.save(checked.data));
  }

  async remove(name: string): Promise<StylePreset[]> {
    return parseList(await this.gateway.remove(name));
  }
}
