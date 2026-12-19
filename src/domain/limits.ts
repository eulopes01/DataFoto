/** Limits shared by every layer. The native side enforces the same values. */
export const MAX_FILE_BYTES = 25 * 1024 * 1024;
/** HEIC photos are decoded natively into raw pixels (4 bytes each), so the cap is lower. */
export const MAX_HEIF_PIXELS = 50_000_000;
export const MAX_PIXELS = 80_000_000;
export const MAX_BATCH_FILES = 200;
export const MAX_QUICK_PHOTOS = 2000;
