import { extractBatch, stampBatch, type BatchFile, type BatchProgress, type StampBatchReport } from "../application/batchRunner";
import { summarizeResults } from "../application/batchSummary";
import { MAX_BATCH_FILES } from "../domain/limits";
import type { ExportFormat, ItemResult } from "../domain/photoMetadata";
import { createBatchStamper } from "../infrastructure/batchStamper";
import { readFileBytes } from "../infrastructure/imageFiles";
import type { AppContext } from "./appContext";
import { createBatchNavigator, type BatchNavigator } from "./batchNavigator";
import { byId } from "./dom";
import { describeErrorCode, describeUnknownError } from "./messages";

interface BatchState {
  files: BatchFile[];
  results: ItemResult[];
  isBusy: boolean;
  cancelRequested: boolean;
  navigator: BatchNavigator;
}

const ACTION_BUTTONS = ["btnBatchStamp", "btnBatchCsv", "btnBatchJson"];

function toBatchFile(file: File): BatchFile {
  return { name: file.name, readBytes: () => readFileBytes(file) };
}

function showProgress(progress: BatchProgress | null): void {
  byId("batchProgressBox").classList.toggle("hidden", progress === null);
  if (progress === null) return;
  byId("batchProgressText").textContent = `${progress.done} / ${progress.total}`;
  const bar = byId<HTMLProgressElement>("batchProgress");
  bar.value = progress.total === 0 ? 0 : Math.round((progress.done / progress.total) * 100);
}

function refreshControls(state: BatchState): void {
  byId<HTMLButtonElement>("btnBatchPick").disabled = state.isBusy;
  state.navigator.setBusy(state.isBusy);
  for (const id of ACTION_BUTTONS) byId<HTMLButtonElement>(id).disabled = state.isBusy || state.results.length === 0;
}

function showSummary(text: string): void {
  byId("batchSummary").textContent = text;
}

function showFailures(report: StampBatchReport | null): void {
  const list = byId("batchFailures");
  list.replaceChildren(
    ...(report?.failures ?? []).map((failure) => {
      const item = document.createElement("li");
      item.textContent = `${failure.fileName}: ${describeErrorCode(failure.code)}`;
      return item;
    }),
  );
}

function describeStampReport(report: StampBatchReport): string {
  const cancelled = report.wasCancelled ? " (cancelado)" : "";
  return `${report.saved} foto(s) carimbada(s) e salva(s), ${report.failures.length} com erro${cancelled}.`;
}

async function withBusy(state: BatchState, work: () => Promise<void>): Promise<void> {
  state.isBusy = true;
  state.cancelRequested = false;
  refreshControls(state);
  try {
    await work();
  } finally {
    state.isBusy = false;
    showProgress(null);
    refreshControls(state);
  }
}

async function readSelection(context: AppContext, state: BatchState, files: File[]): Promise<void> {
  if (files.length > MAX_BATCH_FILES) return context.showToast(describeErrorCode("batch-too-large"));
  await withBusy(state, async () => {
    state.files = files.map(toBatchFile);
    showFailures(null);
    try {
      state.results = await extractBatch(state.files, context.service, { onProgress: showProgress, isCancelled: () => state.cancelRequested });
      state.navigator.setBatch(files, state.results);
      const summary = summarizeResults(state.results);
      showSummary(`${summary.total} foto(s): ${summary.withDate} com data, ${summary.withGps} com GPS, ${summary.failed} com erro.`);
    } catch (error) {
      context.showToast(describeUnknownError(error));
    }
  });
}

async function stampAll(context: AppContext, state: BatchState): Promise<void> {
  await withBusy(state, async () => {
    try {
      if (!(await context.service.chooseOutputFolder())) return;
      const stamper = createBatchStamper(() => context.settings, () => context.exportSettings, context.decodePhoto);
      const control = { onProgress: showProgress, isCancelled: () => state.cancelRequested };
      const report = await stampBatch(state.files, state.results, context.service, stamper, control);
      showSummary(describeStampReport(report));
      showFailures(report);
    } catch (error) {
      context.showToast(describeUnknownError(error));
    }
  });
}

async function exportResults(context: AppContext, format: ExportFormat): Promise<void> {
  try {
    if (await context.service.exportResults(format)) context.showToast(`Exportação ${format.toUpperCase()} concluída.`);
  } catch (error) {
    context.showToast(describeUnknownError(error));
  }
}

export function bindBatchTab(context: AppContext): void {
  const state: BatchState = { files: [], results: [], isBusy: false, cancelRequested: false, navigator: createBatchNavigator(context) };
  const input = byId<HTMLInputElement>("batchFileInput");
  byId("btnBatchPick").addEventListener("click", () => input.click());
  input.addEventListener("change", () => {
    const files = Array.from(input.files ?? []);
    input.value = "";
    if (files.length > 0) void readSelection(context, state, files);
  });
  byId("btnBatchCancel").addEventListener("click", () => (state.cancelRequested = true));
  byId("btnBatchStamp").addEventListener("click", () => void stampAll(context, state));
  byId("btnBatchCsv").addEventListener("click", () => void exportResults(context, "csv"));
  byId("btnBatchJson").addEventListener("click", () => void exportResults(context, "json"));
  refreshControls(state);
}
