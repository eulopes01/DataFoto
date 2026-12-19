import { ExtractionService, type ExtractionSummary } from "../application/extractionService";
import type { ExportFormat } from "../domain/photoMetadata";
import { TauriExtractorGateway } from "../infrastructure/tauriExtractorGateway";
import { describeUnknownError } from "./messages";
import { renderResultsTable } from "./resultsTable";

function getElement<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (element === null) throw new Error("missing-element");
  return element as T;
}

const service = new ExtractionService(new TauriExtractorGateway());
const pickButton = getElement<HTMLButtonElement>("pick-button");
const exportButtons = [getElement<HTMLButtonElement>("export-csv-button"), getElement<HTMLButtonElement>("export-json-button")];
const statusLine = getElement<HTMLParagraphElement>("status");
const resultsContainer = getElement<HTMLDivElement>("results-container");

function showStatus(message: string, isError = false): void {
  statusLine.textContent = message;
  statusLine.classList.toggle("is-error", isError);
}

function summaryMessage(summary: ExtractionSummary): string {
  return `${summary.total} foto(s): ${summary.withDate} com data, ${summary.withGps} com GPS, ${summary.failed} com erro.`;
}

function setBusy(isBusy: boolean, canExport: boolean): void {
  pickButton.disabled = isBusy;
  for (const button of exportButtons) button.disabled = isBusy || !canExport;
}

let hasResults = false;

async function handlePick(): Promise<void> {
  setBusy(true, hasResults);
  try {
    const summary = await service.pickAndExtract();
    if (summary.total > 0) {
      hasResults = true;
      renderResultsTable(resultsContainer, summary.results);
      showStatus(summaryMessage(summary));
    }
  } catch (error) {
    showStatus(describeUnknownError(error), true);
  } finally {
    setBusy(false, hasResults);
  }
}

async function handleExport(format: ExportFormat): Promise<void> {
  setBusy(true, hasResults);
  try {
    const wasSaved = await service.exportResults(format);
    if (wasSaved) showStatus(`Exportação ${format.toUpperCase()} concluída.`);
  } catch (error) {
    showStatus(describeUnknownError(error), true);
  } finally {
    setBusy(false, hasResults);
  }
}

pickButton.addEventListener("click", () => void handlePick());
getElement("export-csv-button").addEventListener("click", () => void handleExport("csv"));
getElement("export-json-button").addEventListener("click", () => void handleExport("json"));
