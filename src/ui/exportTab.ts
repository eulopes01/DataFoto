import { encodeCanvas } from "../infrastructure/imageFiles";
import { createStampPayload } from "../infrastructure/stampPatch";
import type { ExportMime } from "../domain/stampSettings";
import type { AppContext } from "./appContext";
import { bindRange, bindSegmented } from "./controlBinders";
import { byId, pick } from "./dom";
import { describeUnknownError } from "./messages";

export interface ExportTabHandle {
  refreshInfo(): void;
}

function baseName(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, "");
}

async function encodeCurrentImage(context: AppContext): Promise<{ bytes: Uint8Array; mime: ExportMime }> {
  const { mime, jpegQuality } = context.exportSettings;
  context.preview.drawNow();
  return { bytes: await encodeCanvas(context.preview.canvas, mime, jpegQuality / 100), mime };
}

/** Only when the user allowed it. Without this data the saved photo still works; it just cannot have its stamp edited later. */
async function createPayloadForSave(context: AppContext): Promise<Uint8Array | null> {
  const source = context.preview.currentSource;
  if (source === null) return null;
  try {
    return await createStampPayload(source, context.preview.width, context.preview.height, context.settings, context.exportSettings);
  } catch {
    return null;
  }
}

async function saveCurrentImage(context: AppContext): Promise<void> {
  try {
    const { bytes } = await encodeCurrentImage(context);
    const payload = await createPayloadForSave(context);
    if (await context.service.saveStamped(context.session.fileName, bytes, payload)) context.showToast("Imagem salva!");
  } catch (error) {
    context.showToast(describeUnknownError(error));
  }
}

async function shareCurrentImage(context: AppContext): Promise<void> {
  try {
    const { bytes, mime } = await encodeCurrentImage(context);
    const extension = mime === "image/png" ? "png" : "jpg";
    const file = new File([bytes as BlobPart], `${baseName(context.session.fileName)}-geostamp.${extension}`, { type: mime });
    if (!navigator.canShare?.({ files: [file] })) return context.showToast("Compartilhamento não suportado aqui. Use Baixar.");
    await navigator.share({ files: [file], title: "GeoStamp" });
  } catch (error) {
    if ((error as { name?: string }).name !== "AbortError") context.showToast("Compartilhamento não concluído.");
  }
}

function bindOutputSettings(context: AppContext): void {
  const qualityRow = byId("jpegQualityRow");
  bindSegmented("exportFormatSeg", (value) => {
    context.exportSettings.mime = pick<ExportMime>(value, ["image/jpeg", "image/png"], "image/jpeg");
    qualityRow.classList.toggle("hidden", context.exportSettings.mime !== "image/jpeg");
  });
  const embed = byId<HTMLInputElement>("checkEmbedEditData");
  embed.addEventListener("change", () => {
    context.exportSettings.embedEditData = embed.checked;
  });
  bindRange(byId<HTMLInputElement>("rangeQuality"), byId("valQuality"), (value) => `${value}%`, (value) => {
    context.exportSettings.jpegQuality = value;
  });
}

export function bindExportTab(context: AppContext): ExportTabHandle {
  bindOutputSettings(context);
  for (const id of ["btnExportTop", "btnDownloadMain"]) {
    byId<HTMLButtonElement>(id).addEventListener("click", () => void saveCurrentImage(context));
  }
  const shareButton = byId<HTMLButtonElement>("btnShare");
  if (typeof navigator.share !== "function") shareButton.classList.add("hidden");
  shareButton.addEventListener("click", () => void shareCurrentImage(context));
  const refreshInfo = (): void => {
    const resolution = `${context.preview.width} × ${context.preview.height} px`;
    byId("metaResolution").textContent = resolution;
    byId("exportResInfo").textContent = resolution;
    byId("metaSourceLabel").textContent = context.session.isDemo ? "Imagem demo" : context.session.fileName;
    byId("exportNameInfo").textContent = context.session.fileName;
  };
  return { refreshInfo };
}
