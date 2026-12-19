import { findViewableIndex, firstViewableIndex, viewPosition, type StepDirection } from "../application/batchNavigation";
import { applyExifFields, stampFieldsFromResult } from "../application/exifPrefill";
import type { ItemResult } from "../domain/photoMetadata";
import { decodeImage } from "../infrastructure/imageFiles";
import type { AppContext } from "./appContext";
import { byId } from "./dom";
import { describeUnknownError } from "./messages";
import { markSelectedRow, renderResultsTable } from "./resultsTable";

const TYPING_TAGS = ["INPUT", "SELECT", "TEXTAREA"];

export interface BatchNavigator {
  /** Shows a new batch: draws the table and puts the first photo that can be shown on the canvas. */
  setBatch(files: readonly File[], results: readonly ItemResult[]): void;
  setBusy(isBusy: boolean): void;
}

interface NavigatorState {
  files: readonly File[];
  results: readonly ItemResult[];
  current: number | null;
  isBusy: boolean;
  requestId: number;
}

function updateControls(state: NavigatorState): void {
  const { current, results } = state;
  const prev = current === null ? null : findViewableIndex(results, current, -1);
  const next = current === null ? null : findViewableIndex(results, current, 1);
  byId<HTMLButtonElement>("btnBatchPrev").disabled = state.isBusy || prev === null;
  byId<HTMLButtonElement>("btnBatchNext").disabled = state.isBusy || next === null;
  markSelectedRow(byId("batchResults"), current);
  byId("batchNavLabel").textContent = describeCurrent(state);
}

function describeCurrent(state: NavigatorState): string {
  if (state.current === null) return state.results.length === 0 ? "Nenhuma foto selecionada" : "Nenhuma foto pode ser exibida";
  const { position, total } = viewPosition(state.results, state.current);
  return `${position} de ${total}: ${state.files[state.current]?.name ?? ""}`;
}

/** The photo's own EXIF goes on the canvas, as in the stamped output. Nothing the user typed is used for date or GPS. */
function applyToSession(context: AppContext, file: File, result: ItemResult, bitmap: ImageBitmap): void {
  const fields = stampFieldsFromResult(result);
  Object.assign(context.settings, applyExifFields(context.settings, fields, false));
  Object.assign(context.session, { fileName: file.name, isDemo: false, exif: fields });
  context.preview.setSource(bitmap);
  context.onPhotoChange();
}

async function show(context: AppContext, state: NavigatorState, index: number): Promise<void> {
  const file = state.files[index];
  const result = state.results[index];
  if (file === undefined || result === undefined) return;
  const requestId = ++state.requestId;
  try {
    const bitmap = await decodeImage(file);
    if (requestId !== state.requestId) return bitmap.close();
    applyToSession(context, file, result, bitmap);
    state.current = index;
    updateControls(state);
  } catch (error) {
    if (requestId === state.requestId) context.showToast(describeUnknownError(error));
  }
}

function step(context: AppContext, state: NavigatorState, direction: StepDirection): void {
  if (state.isBusy || state.current === null) return;
  const target = findViewableIndex(state.results, state.current, direction);
  if (target !== null) void show(context, state, target);
}

function isArrowForBatch(event: KeyboardEvent): boolean {
  const target = event.target;
  const isTyping = target instanceof HTMLElement && TYPING_TAGS.includes(target.tagName);
  const isBatchTabOpen = byId("tab-lote").classList.contains("active");
  return isBatchTabOpen && !isTyping && !event.altKey && !event.ctrlKey && !event.metaKey;
}

export function createBatchNavigator(context: AppContext): BatchNavigator {
  const state: NavigatorState = { files: [], results: [], current: null, isBusy: false, requestId: 0 };
  const select = (index: number): void => void show(context, state, index);
  byId("btnBatchPrev").addEventListener("click", () => step(context, state, -1));
  byId("btnBatchNext").addEventListener("click", () => step(context, state, 1));
  document.addEventListener("keydown", (event) => {
    if (!isArrowForBatch(event)) return;
    if (event.key === "ArrowLeft") step(context, state, -1);
    if (event.key === "ArrowRight") step(context, state, 1);
  });
  return {
    setBatch(files, results) {
      Object.assign(state, { files, results, current: null, requestId: state.requestId + 1 });
      renderResultsTable(byId("batchResults"), results, select);
      updateControls(state);
      const first = firstViewableIndex(results);
      if (first !== null) void show(context, state, first);
    },
    setBusy(isBusy) {
      state.isBusy = isBusy;
      updateControls(state);
    },
  };
}
