import type { StylePresetService } from "../application/stylePresetService";
import { applyPresetStyle, createPreset, MAX_PRESET_NAME_CHARS, type StylePreset } from "../domain/stylePreset";
import type { AppContext } from "./appContext";
import { syncAllControls } from "./controlSync";
import { byId } from "./dom";
import { describeUnknownError } from "./messages";
import type { PresetRegistry } from "./presetRegistry";

const CONFIRM_WINDOW_MS = 4000;

function fillOptions(select: HTMLSelectElement, presets: readonly StylePreset[], keep: string): void {
  select.replaceChildren(
    ...presets.map((preset) => {
      const option = document.createElement("option");
      option.value = preset.name;
      option.textContent = preset.name;
      return option;
    }),
  );
  if (presets.some((preset) => preset.name === keep)) select.value = keep;
}

function applyPreset(context: AppContext, preset: StylePreset): void {
  applyPresetStyle(context.settings, preset);
  Object.assign(context.exportSettings, preset.export);
  syncAllControls(context.settings, context.exportSettings);
  context.onPhotoChange();
}

export function bindPresetControls(context: AppContext, presets: StylePresetService, registry: PresetRegistry): void {
  const select = byId<HTMLSelectElement>("selectPreset");
  const nameInput = byId<HTMLInputElement>("inputPresetName");
  const deleteButton = byId<HTMLButtonElement>("btnPresetDelete");
  const applyButton = byId<HTMLButtonElement>("btnPresetApply");
  const status = byId("presetStatus");
  let deleteArmedUntil = 0;

  const refresh = (): void => {
    fillOptions(select, registry.presets, select.value);
    const isEmpty = registry.presets.length === 0;
    applyButton.disabled = isEmpty;
    deleteButton.disabled = isEmpty;
    select.disabled = isEmpty;
  };
  registry.onChange(refresh);

  const run = async (work: () => Promise<void>): Promise<void> => {
    try {
      await work();
    } catch (error) {
      context.showToast(describeUnknownError(error));
    }
  };

  applyButton.addEventListener("click", () => {
    const preset = registry.find(select.value);
    if (preset === undefined) return;
    applyPreset(context, preset);
    context.showToast(`Estilo "${preset.name}" aplicado.`);
  });

  byId("btnPresetSave").addEventListener("click", () =>
    void run(async () => {
      const name = nameInput.value.trim().slice(0, MAX_PRESET_NAME_CHARS);
      if (name === "") return context.showToast("Digite um nome para o estilo.");
      const existed = registry.find(name) !== undefined;
      registry.replaceAll(await presets.save(createPreset(name, context.settings, context.exportSettings)));
      select.value = registry.presets.find((preset) => preset.name.toLowerCase() === name.toLowerCase())?.name ?? select.value;
      nameInput.value = "";
      context.showToast(existed ? `Estilo "${name}" atualizado.` : `Estilo "${name}" salvo.`);
    }),
  );

  deleteButton.addEventListener("click", () =>
    void run(async () => {
      if (Date.now() > deleteArmedUntil) {
        deleteArmedUntil = Date.now() + CONFIRM_WINDOW_MS;
        status.textContent = `Clique em Excluir de novo para apagar "${select.value}".`;
        return;
      }
      deleteArmedUntil = 0;
      registry.replaceAll(await presets.remove(select.value));
      status.textContent = "Estilo excluído.";
    }),
  );

  void run(async () => registry.replaceAll(await presets.list()));
}
