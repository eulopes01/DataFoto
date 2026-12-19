import { formatAltitude, formatCamera, formatCoordinates, formatLocalDateTime, formatText } from "../domain/formatters";
import type { ItemResult } from "../domain/photoMetadata";
import { describeErrorCode, describeWarning } from "./messages";

const COLUMNS = ["Arquivo", "Data/hora local", "Fuso", "GPS (UTC)", "Coordenadas", "Altitude", "Câmera", "Avisos"];

function createCell(text: string): HTMLTableCellElement {
  const cell = document.createElement("td");
  cell.textContent = text;
  return cell;
}

function createHeader(): HTMLTableSectionElement {
  const head = document.createElement("thead");
  const row = head.insertRow();
  for (const title of COLUMNS) {
    const cell = document.createElement("th");
    cell.scope = "col";
    cell.textContent = title;
    row.append(cell);
  }
  return head;
}

function buildCells(item: ItemResult): string[] {
  const metadata = item.metadata;
  if (metadata === null) {
    return [item.fileName, ...Array(COLUMNS.length - 2).fill("—"), describeErrorCode(item.errorCode ?? "")];
  }
  return [
    item.fileName,
    formatLocalDateTime(metadata.capturedAtLocal),
    formatText(metadata.utcOffset),
    formatText(metadata.gpsTimestampUtc),
    formatCoordinates(metadata.gpsPosition),
    formatAltitude(metadata.gpsPosition),
    formatCamera(metadata),
    item.warnings.map(describeWarning).join(" "),
  ];
}

function createRow(item: ItemResult): HTMLTableRowElement {
  const row = document.createElement("tr");
  if (item.errorCode !== null) row.className = "row-error";
  for (const text of buildCells(item)) row.append(createCell(text));
  return row;
}

/** Every value goes through `textContent`, so file-controlled text can never become markup. */
export function renderResultsTable(container: HTMLElement, results: ItemResult[]): void {
  container.replaceChildren();
  if (results.length === 0) return;
  const table = document.createElement("table");
  const body = document.createElement("tbody");
  body.append(...results.map(createRow));
  table.append(createHeader(), body);
  container.append(table);
}
