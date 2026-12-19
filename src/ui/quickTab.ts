import { runQuickStamp, type QuickStampReport } from "../application/quickStampRunner";
import type { QuickStampService } from "../application/quickStampService";
import type { BatchProgress } from "../application/batchRunner";
import { settingsFromPreset } from "../domain/stylePreset";
import type { ExportSettings, StampSettings } from "../domain/stampSettings";
import { createBatchStamper } from "../infrastructure/batchStamper";
import type { AppContext } from "./appContext";
import { byId } from "./dom";
import { describeErrorCode, describeUnknownError } from "./messages";
import type { PresetRegistry } from "./presetRegistry";

const CURRENT_STYLE = "";

interface QuickState {
  isBusy: boolean;
  cancelRequested: boolean;
}

function fillOptions(select: HTMLSelectElement, registry: PresetRegistry): void {
  const keep = select.value;
  const current = document.createElement("option");
  current.value = CURRENT_STYLE;
  current.textContent = "Estilo atual (aba Estilo)";
  select.replaceChildren(
    current,
    ...registry.presets.map((preset) => {
      const option = document.createElement("option");
      option.value = preset.name;
      option.textContent = preset.name;
      return option;
    }),
  );
  if (keep === CURRENT_STYLE || registry.find(keep) !== undefined) select.value = keep;
}

/** A copy taken when the run starts, so changing a control during the run never mixes two styles. */
function chooseStyle(context: AppContext, registry: PresetRegistry, name: string): { settings: StampSettings; exportSettings: ExportSettings } {
  const preset = registry.find(name);
  if (preset === undefined) return { settings: { ...context.settings }, exportSettings: { ...context.exportSettings } };
  return { settings: settingsFromPreset(preset), exportSettings: { ...preset.export, embedEditData: context.exportSettings.embedEditData } };
}

function showProgress(progress: BatchProgress | null): void {
  byId("quickProgressBox").classList.toggle("hidden", progress === null);
  if (progress === null) return;
  byId("quickProgressText").textContent = `${progress.done} / ${progress.total}`;
  byId<HTMLProgressElement>("quickProgress").value = progress.total === 0 ? 0 : Math.round((progress.done / progress.total) * 100);
}

function fillList(listId: string, lines: readonly string[]): void {
  byId(listId).replaceChildren(
    ...lines.map((line) => {
      const item = document.createElement("li");
      item.textContent = line;
      return item;
    }),
  );
}

function showReport(report: QuickStampReport): void {
  const cancelled = report.wasCancelled ? " (cancelado)" : "";
  byId("quickSummary").textContent =
    `${report.saved} foto(s) carimbada(s) e salva(s), ${report.skippedWithoutDate.length} sem data (puladas), ${report.failures.length} com erro${cancelled}.`;
  fillList("quickSkipped", report.skippedWithoutDate);
  fillList("quickFailures", report.failures.map((failure) => `${failure.fileName}: ${describeErrorCode(failure.code)}`));
  byId("quickReportCard").classList.toggle("hidden", report.skippedWithoutDate.length === 0 && report.failures.length === 0);
}

async function chooseFolders(service: QuickStampService): Promise<string[] | null> {
  const names = await service.chooseSourceFolder();
  if (names === null) return null;
  byId("quickSummary").textContent = `${names.length} foto(s) encontrada(s). Escolha onde salvar.`;
  return (await service.chooseOutputFolder()) ? names : null;
}

async function runChosen(context: AppContext, registry: PresetRegistry, service: QuickStampService, names: string[], state: QuickState): Promise<void> {
  const { settings, exportSettings } = chooseStyle(context, registry, byId<HTMLSelectElement>("selectQuickPreset").value);
  const stamp = createBatchStamper(() => settings, () => exportSettings, context.decodePhoto);
  const ports = {
    readPhoto: (index: number) => service.readPhoto(index),
    readExif: (fileName: string, bytes: Uint8Array) => context.service.readExif(fileName, bytes),
    stamp,
    savePhoto: (index: number, stamped: { image: Uint8Array; payload: Uint8Array | null }) => service.savePhoto(index, stamped.image, stamped.payload),
  };
  showProgress({ done: 0, total: names.length });
  showReport(await runQuickStamp(names, ports, { onProgress: showProgress, isCancelled: () => state.cancelRequested }));
}

export function bindQuickTab(context: AppContext, registry: PresetRegistry, service: QuickStampService): void {
  const state: QuickState = { isBusy: false, cancelRequested: false };
  const select = byId<HTMLSelectElement>("selectQuickPreset");
  const start = byId<HTMLButtonElement>("btnQuickStart");
  fillOptions(select, registry);
  registry.onChange(() => fillOptions(select, registry));
  byId("btnQuickCancel").addEventListener("click", () => (state.cancelRequested = true));
  start.addEventListener("click", async () => {
    if (state.isBusy) return;
    state.isBusy = true;
    state.cancelRequested = false;
    start.disabled = select.disabled = true;
    byId("quickReportCard").classList.add("hidden");
    try {
      const names = await chooseFolders(service);
      if (names === null) byId("quickSummary").textContent = "";
      else await runChosen(context, registry, service, names, state);
    } catch (error) {
      context.showToast(describeUnknownError(error));
    } finally {
      state.isBusy = false;
      start.disabled = select.disabled = false;
      showProgress(null);
    }
  });
}
