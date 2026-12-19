import { PhotoService } from "../application/photoService";
import { createDefaultSettings, DEFAULT_EXPORT_SETTINGS } from "../domain/stampSettings";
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
import { createToast } from "./toast";

function createContext(): AppContext {
  const settings = { ...createDefaultSettings(), ...currentDateAndTime() };
  const context: AppContext = {
    settings,
    exportSettings: { ...DEFAULT_EXPORT_SETTINGS },
    session: { fileName: DEMO_FILE_NAME, isDemo: true, exif: null },
    preview: new PreviewController(byId<HTMLCanvasElement>("previewCanvas"), () => settings),
    service: new PhotoService(new TauriPhotoGateway()),
    showToast: createToast(byId("toast")),
    onChange: () => undefined,
    onPhotoChange: () => undefined,
  };
  return context;
}

function start(): void {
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
  bindTabs();
  bindStyleTab(context);
  bindPhotoControls(context);
  bindBatchTab(context);
  dataTab.syncInputs();
  showDemoPhoto(context);
}

start();
