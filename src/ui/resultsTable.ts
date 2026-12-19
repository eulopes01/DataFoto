import { formatCoordinates, formatLocalDateTime } from "../domain/formatters";
import type { ItemResult } from "../domain/photoMetadata";
import { describeErrorCode, describeWarning } from "./messages";

const COLUMNS = ["Arquivo", "Data/hora", "Coordenadas", "Avisos"];

function createCell(text: string): HTMLTableCellElement {
  const cell = document.createElement("td");
  cell.textContent = text;
  cell.title = text;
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
  if (metadata === null) return [item.fileName, "—", "—", describeErrorCode(item.errorCode ?? "")];
  return [
    item.fileName,
    formatLocalDateTime(metadata.capturedAtLocal),
    formatCoordinates(metadata.gpsPosition),
    item.warnings.map(describeWarning).join(" "),
  ];
}

export type RowSelectHandler = (index: number) => void;

function makeSelectable(row: HTMLTableRowElement, index: number, onSelect: RowSelectHandler): void {
  row.dataset["index"] = String(index);
  row.tabIndex = 0;
  row.addEventListener("click", () => onSelect(index));
  row.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    onSelect(index);
  });
}

function createRow(item: ItemResult, index: number, onSelect: RowSelectHandler | undefined): HTMLTableRowElement {
  const row = document.createElement("tr");
  if (item.errorCode !== null) row.className = "row-error";
  else if (onSelect !== undefined) makeSelectable(row, index, onSelect);
  for (const text of buildCells(item)) row.append(createCell(text));
  return row;
}

/** Every value goes through `textContent`, so file-controlled text can never become markup. */
export function renderResultsTable(container: HTMLElement, results: readonly ItemResult[], onSelect?: RowSelectHandler): void {
  container.replaceChildren();
  if (results.length === 0) return;
  const table = document.createElement("table");
  const body = document.createElement("tbody");
  body.append(...results.map((item, index) => createRow(item, index, onSelect)));
  table.append(createHeader(), body);
  container.append(table);
}

/** Highlights the row of the photo on screen (`null` clears it) and keeps it in view. */
export function markSelectedRow(container: HTMLElement, selectedIndex: number | null): void {
  for (const row of Array.from(container.querySelectorAll<HTMLElement>("tbody tr"))) {
    const isSelected = selectedIndex !== null && row.dataset["index"] === String(selectedIndex);
    row.classList.toggle("is-selected", isSelected);
    if (isSelected) {
      row.setAttribute("aria-current", "true");
      row.scrollIntoView?.({ block: "nearest" });
    } else {
      row.removeAttribute("aria-current");
    }
  }
}
