import type { ExifStampFields } from "../application/exifPrefill";
import type { PhotoService } from "../application/photoService";
import type { ExportSettings, StampSettings } from "../domain/stampSettings";
import type { PhotoDecoder } from "../infrastructure/photoDecoder";
import type { PreviewController } from "./previewController";
import type { ShowToast } from "./toast";

/** What is currently on the canvas. `exif` is the photo's own data, used to tell if the user edited it. */
export interface PhotoSession {
  fileName: string;
  isDemo: boolean;
  exif: ExifStampFields | null;
  /** The photo was saved by this app with its stamp data, so the stamp on the canvas can be edited. */
  isRestoredStamp: boolean;
}

export interface AppContext {
  settings: StampSettings;
  exportSettings: ExportSettings;
  session: PhotoSession;
  preview: PreviewController;
  service: PhotoService;
  decodePhoto: PhotoDecoder;
  showToast: ShowToast;
  /** A setting changed: redraw and refresh what depends on it. */
  onChange: () => void;
  /** A different photo (or the demo) is now on the canvas: refresh every field and label. */
  onPhotoChange: () => void;
}
