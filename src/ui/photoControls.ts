import { applyExifFields, hasDate, hasGps, stampFieldsFromResult } from "../application/exifPrefill";
import { createDemoImage } from "../infrastructure/demoImage";
import { readFileBytes } from "../infrastructure/imageFiles";
import type { AppContext } from "./appContext";
import { byId } from "./dom";
import { describeErrorCode, describeUnknownError } from "./messages";

const DEMO_FILE_NAME = "foto-demo.jpg";

function describeLoadedPhoto(hasExifDate: boolean, hasExifGps: boolean): string {
  if (hasExifDate && hasExifGps) return "Foto carregada. Data e GPS lidos do EXIF.";
  if (hasExifDate) return "Foto carregada. Sem GPS no EXIF: informe as coordenadas.";
  if (hasExifGps) return "Foto carregada. Sem data no EXIF: confira a data informada.";
  return "Foto carregada. Sem EXIF: preencha data e GPS manualmente.";
}

const HEIF_NAME = /\.(heic|heif)$/i;

/** Some systems report no type for .heic files, so the name is accepted too. The native side checks the real bytes. */
function looksLikeImage(file: File): boolean {
  return file.type.startsWith("image/") || HEIF_NAME.test(file.name);
}

/** The native side checks size, type and declared dimensions first, so a bad file never reaches the decoder. */
async function loadPhoto(context: AppContext, file: File): Promise<void> {
  if (!looksLikeImage(file)) return context.showToast("Selecione um arquivo de imagem válido.");
  try {
    const result = await context.service.readExif(file.name, await readFileBytes(file));
    if (result.errorCode !== null) return context.showToast(describeErrorCode(result.errorCode));
    const bitmap = await context.decodePhoto(file);
    const fields = stampFieldsFromResult(result);
    Object.assign(context.settings, applyExifFields(context.settings, fields, true));
    Object.assign(context.session, { fileName: file.name, isDemo: false, exif: fields });
    context.preview.setSource(bitmap);
    context.onPhotoChange();
    context.showToast(describeLoadedPhoto(hasDate(fields), hasGps(fields)));
  } catch (error) {
    context.showToast(describeUnknownError(error));
  }
}

function showDemoPhoto(context: AppContext): void {
  Object.assign(context.session, { fileName: DEMO_FILE_NAME, isDemo: true, exif: null });
  context.preview.setSource(createDemoImage());
  context.onPhotoChange();
}

export function bindPhotoControls(context: AppContext): void {
  const input = byId<HTMLInputElement>("fileInput");
  for (const id of ["btnUploadTop", "btnChangePhoto"]) byId(id).addEventListener("click", () => input.click());
  input.addEventListener("change", () => {
    const file = input.files?.[0];
    input.value = "";
    if (file !== undefined) void loadPhoto(context, file);
  });
  byId("btnResetDemo").addEventListener("click", () => {
    showDemoPhoto(context);
    context.showToast("Voltou para a imagem de exemplo.");
  });
}

export { showDemoPhoto, DEMO_FILE_NAME };
