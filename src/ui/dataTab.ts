import { describeDataOrigin, type DataOrigin } from "../application/exifPrefill";
import { MAX_LOCATION_CHARS, type CoordFormat, type DateFormat, type StampSettings, type TimeFormat } from "../domain/stampSettings";
import { pad, weekdayName } from "../domain/stampText";
import type { AppContext } from "./appContext";
import { bindSegmented } from "./controlBinders";
import { byId, pick, queryAll } from "./dom";

const ORIGIN_NOTES: Record<DataOrigin, { text: string; className: string }> = {
  exif: { text: "Dados lidos do EXIF da foto.", className: "is-exif" },
  "exif-edited": { text: "Dados do EXIF editados manualmente. O carimbo mostra o que está nos campos.", className: "is-edited" },
  manual: { text: "Dados informados manualmente.", className: "" },
  "restored-stamp": { text: "Carimbo do DataFoto reaberto. Edite os dados e o estilo e salve; o carimbo antigo é substituído.", className: "is-exif" },
};

const TOGGLE_KEYS = ["showDate", "showWeekday", "showTime", "showCoords", "showLocation"] as const;

export interface DataTabHandle {
  syncInputs(): void;
  updateOrigin(): void;
}

function currentDateAndTime(): Pick<StampSettings, "date" | "time"> {
  const now = new Date();
  return {
    date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    time: `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`,
  };
}

function bindVisibilityChips(context: AppContext): void {
  for (const chip of queryAll<HTMLButtonElement>(".chip-toggle")) {
    const key = TOGGLE_KEYS.find((candidate) => candidate === chip.dataset["toggle"]);
    if (key === undefined) continue;
    chip.addEventListener("click", () => {
      context.settings[key] = !context.settings[key];
      chip.classList.toggle("active", context.settings[key]);
      context.onChange();
    });
  }
}

function bindTextInput(id: string, apply: (value: string) => void, context: AppContext): void {
  byId<HTMLInputElement>(id).addEventListener("input", (event) => {
    apply((event.target as HTMLInputElement).value);
    context.onChange();
  });
}

function bindFormatSelects(context: AppContext): void {
  const dateSelect = byId<HTMLSelectElement>("selectDateFormat");
  const timeSelect = byId<HTMLSelectElement>("selectTimeFormat");
  dateSelect.addEventListener("change", () => {
    context.settings.dateFormat = pick<DateFormat>(dateSelect.value, ["dmy", "dmmmy", "ymd"], "dmy");
    context.onChange();
  });
  timeSelect.addEventListener("change", () => {
    context.settings.timeFormat = pick<TimeFormat>(timeSelect.value, ["24h", "24hs", "12h"], "24h");
    context.onChange();
  });
}

function geolocationMessage(error: GeolocationPositionError): string {
  return error.code === error.PERMISSION_DENIED ? "Permissão de localização negada." : "Não foi possível obter o GPS agora.";
}

function bindDeviceGps(context: AppContext, sync: () => void): void {
  const button = byId<HTMLButtonElement>("btnGps");
  button.addEventListener("click", () => {
    if (!("geolocation" in navigator)) return context.showToast("GPS indisponível neste computador.");
    button.disabled = true;
    context.showToast("Obtendo localização...");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        button.disabled = false;
        context.settings.lat = position.coords.latitude.toFixed(5);
        context.settings.lon = position.coords.longitude.toFixed(5);
        sync();
        context.onChange();
        context.showToast("Coordenadas GPS atualizadas.");
      },
      (error) => {
        button.disabled = false;
        context.showToast(geolocationMessage(error));
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  });
}

export function bindDataTab(context: AppContext): DataTabHandle {
  const { settings } = context;
  const syncInputs = (): void => {
    byId<HTMLInputElement>("inputDate").value = settings.date;
    byId<HTMLInputElement>("inputTime").value = settings.time;
    byId<HTMLInputElement>("inputLat").value = settings.lat;
    byId<HTMLInputElement>("inputLon").value = settings.lon;
    byId<HTMLInputElement>("inputLocation").value = settings.location;
    byId("weekdayPreview").textContent = weekdayName(settings.date) || "—";
  };
  const updateOrigin = (): void => {
    const note = ORIGIN_NOTES[describeDataOrigin(settings, context.session.exif, context.session.isRestoredStamp)];
    const element = byId("dataOriginNote");
    element.textContent = note.text;
    element.className = `origin-note ${note.className}`.trim();
    byId("weekdayPreview").textContent = weekdayName(settings.date) || "—";
  };
  bindVisibilityChips(context);
  bindFormatSelects(context);
  bindTextInput("inputDate", (value) => (settings.date = value), context);
  bindTextInput("inputTime", (value) => (settings.time = value), context);
  bindTextInput("inputLat", (value) => (settings.lat = value), context);
  bindTextInput("inputLon", (value) => (settings.lon = value), context);
  bindTextInput("inputLocation", (value) => (settings.location = value.slice(0, MAX_LOCATION_CHARS)), context);
  bindSegmented("coordFormatSeg", (value) => {
    settings.coordFormat = pick<CoordFormat>(value, ["dec", "dms"], "dec");
    context.onChange();
  });
  byId<HTMLButtonElement>("btnNow").addEventListener("click", () => {
    Object.assign(settings, currentDateAndTime());
    syncInputs();
    context.onChange();
    context.showToast("Data e hora atualizadas.");
  });
  bindDeviceGps(context, syncInputs);
  return { syncInputs, updateOrigin };
}

export { currentDateAndTime };
