import { describe, expect, it } from "vitest";

import { markSelectedRow, renderResultsTable } from "../src/ui/resultsTable";
import { describeUnknownError } from "../src/ui/messages";
import { completeItem, failedItem } from "./fixtures";

describe("renderResultsTable", () => {
  it("renders one row per result", () => {
    const container = document.createElement("div");
    renderResultsTable(container, [completeItem(), failedItem("file-too-large")]);
    expect(container.querySelectorAll("tbody tr")).toHaveLength(2);
    expect(container.textContent).toContain("Arquivo maior que 25 MB.");
  });

  it("never turns hostile file-controlled text into markup", () => {
    const hostile = "<img src=x onerror=alert(1)><script>alert(2)</script>";
    const item = completeItem({ fileName: hostile });
    item.metadata!.cameraMake = { value: hostile, source: "exif" };
    const container = document.createElement("div");
    renderResultsTable(container, [item]);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("script")).toBeNull();
    expect(container.textContent).toContain(hostile);
  });

  it("clears the table for an empty list", () => {
    const container = document.createElement("div");
    renderResultsTable(container, [completeItem()]);
    renderResultsTable(container, []);
    expect(container.children).toHaveLength(0);
  });
});

describe("row selection", () => {
  it("makes only rows without error selectable and reports their index", () => {
    const container = document.createElement("div");
    const selected: number[] = [];
    renderResultsTable(container, [failedItem("not-an-image"), completeItem()], (index) => selected.push(index));
    const rows = container.querySelectorAll<HTMLElement>("tbody tr");
    rows[0]?.click();
    rows[1]?.click();
    rows[1]?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    expect(selected).toEqual([1, 1]);
  });

  it("marks one row at a time and clears the mark", () => {
    const container = document.createElement("div");
    renderResultsTable(container, [completeItem(), completeItem()], () => undefined);
    markSelectedRow(container, 1);
    const rows = container.querySelectorAll("tbody tr");
    expect(rows[0]?.classList.contains("is-selected")).toBe(false);
    expect(rows[1]?.getAttribute("aria-current")).toBe("true");
    markSelectedRow(container, null);
    expect(container.querySelector(".is-selected")).toBeNull();
  });
});

describe("describeUnknownError", () => {
  it("maps known codes and hides everything else", () => {
    expect(describeUnknownError({ code: "export-failed" })).toContain("gravar");
    expect(describeUnknownError({ code: "__proto__" })).toBe("Ocorreu um erro inesperado.");
    expect(describeUnknownError(new Error("C:\\secret\\path"))).toBe("Ocorreu um erro inesperado.");
    expect(describeUnknownError("boom")).toBe("Ocorreu um erro inesperado.");
  });
});
