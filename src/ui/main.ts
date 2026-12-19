import { PhotoService } from "../application/photoService";
import { createDefaultSettings, DEFAULT_EXPORT_SETTINGS } from "../domain/stampSettings";
import { createPhotoDecoder } from "../infrastructure/photoDecoder";
import { TauriPhotoGateway } from "../infrastructure/tauriPhotoGateway";
import type { AppContext } from "./appContext";
import { bindBatchTab } from "./batchTab";
import { bindDataTab, currentDateAndTime } from "./dataTab";
import { byId } from "./dom";
import { bindExportTab } from "./exportTab";
import { bindPhotoControls, DEMO_FILE_NAME, showDemoPhoto } from "./photoControls";
import { PreviewController } from "./previewController";
import { bindStyleTab } from "./styleTab";
import { bindTabs } from "./tabs";
import { dismissSplash } from "./splashScreen";
import { bindThemeSwitch } from "./themeSwitch";
import { createToast } from "./toast";

function createContext(): AppContext {
  const service = new PhotoService(new TauriPhotoGateway());
  const settings = { ...createDefaultSettings(), ...currentDateAndTime() };
  const context: AppContext = {
    settings,
    exportSettings: { ...DEFAULT_EXPORT_SETTINGS },
    session: { fileName: DEMO_FILE_NAME, isDemo: true, exif: null, isRestoredStamp: false },
    preview: new PreviewController(byId<HTMLCanvasElement>("previewCanvas"), () => settings),
    service,
    decodePhoto: createPhotoDecoder(service),
    showToast: createToast(byId("toast")),
    onChange: () => undefined,
    onPhotoChange: () => undefined,
  };
  return context;
}

function start(): void {
  const startedAtMs = Date.now();
  const context = createContext();
  const dataTab = bindDataTab(context);
  const exportTab = bindExportTab(context);
  context.onChange = () => {
    context.preview.render();
    dataTab.updateOrigin();
  };
  context.onPhotoChange = () => {
    dataTab.syncInputs();
    dataTab.updateOrigin();
    exportTab.refreshInfo();
    context.preview.render();
  };
  bindThemeSwitch();
  bindTabs();
  bindStyleTab(context);
  bindPhotoControls(context);
  bindBatchTab(context);
  dataTab.syncInputs();
  showDemoPhoto(context);
  dismissSplash(startedAtMs);
}

start();
