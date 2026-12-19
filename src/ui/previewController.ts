import type { StampSettings } from "../domain/stampSettings";
import { drawStampedImage } from "../infrastructure/canvasStampRenderer";

export type PreviewSource = ImageBitmap | HTMLCanvasElement;

/** Owns the preview canvas. The canvas always has the photo's real size; CSS only scales it on screen. */
export class PreviewController {
  private source: PreviewSource | null = null;
  private pendingFrame = 0;

  constructor(
    readonly canvas: HTMLCanvasElement,
    private readonly getSettings: () => StampSettings,
  ) {}

  get width(): number {
    return this.source?.width ?? 0;
  }

  get height(): number {
    return this.source?.height ?? 0;
  }

  /** The clean photo (without the stamp) that is on the canvas now. */
  get currentSource(): PreviewSource | null {
    return this.source;
  }

  setSource(source: PreviewSource): void {
    if (this.source !== null && "close" in this.source) this.source.close();
    this.source = source;
    this.drawNow();
  }

  /** Coalesces many quick changes (a slider drag) into one redraw per frame. */
  render(): void {
    if (this.pendingFrame !== 0) return;
    this.pendingFrame = window.requestAnimationFrame(() => {
      this.pendingFrame = 0;
      this.drawNow();
    });
  }

  drawNow(): void {
    const context = this.canvas.getContext("2d");
    if (this.source === null || context === null) return;
    if (this.canvas.width !== this.source.width || this.canvas.height !== this.source.height) {
      this.canvas.width = this.source.width;
      this.canvas.height = this.source.height;
    }
    drawStampedImage(context, this.source, this.source.width, this.source.height, this.getSettings());
  }
}
