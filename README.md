# Photo Data Extractor

Desktop app (Tauri 2 + TypeScript + Rust, Windows 11 and Linux) that reads **date/time, GPS coordinates, altitude and camera** from the EXIF metadata of one or many photos, shows them in a table and exports CSV/JSON. Everything runs locally: no network access.

**Stage 1 (this version):** EXIF. **Stage 2 (planned):** OCR for text printed on the image, as a fallback behind the same result model (`source: "ocr"` is already reserved).

## Setup
- Node 20+ and Rust (stable). No environment variables are needed.
- Linux only: `sudo apt install libwebkit2gtk-4.1-dev libgtk-3-dev libsoup-3.0-dev librsvg2-dev libayatana-appindicator3-dev build-essential pkg-config`
- `npm install`

## Run
- Development: `npm run tauri dev`
- Installer: `npm run tauri build`

## Tests
- Rust core and contract: `cargo test --workspace`
- Front end: `npm test` (and `npm run typecheck`)
- Regenerate the Rust↔TypeScript contract fixture: `UPDATE_CONTRACT=1 cargo test -p extractor-core --test contract`

## Architecture
- `crates/extractor-core` (pure Rust, no Tauri): `file_validator` (size cap, magic bytes), `exif_reader`, `coordinate_parser`, `datetime_parser`, `batch`, `export` (CSV/JSON), `file_writer` (atomic write).
- `src-tauri`: two IPC commands only. The native dialogs are opened in Rust, so the WebView never sends file paths. The last results live in Rust, so exports never depend on data sent back by the WebView.
- `src` (`domain → application → infrastructure`, plus `ui`): the UI validates every response with a strict `zod` schema and renders only through `textContent`.

## Limits and notes
- Up to 200 photos per batch, 25 MB per file. Supported: JPEG, PNG, TIFF, WebP, HEIC/HEIF/AVIF.
- `DateTimeOriginal` has no timezone. The offset is shown only when the camera recorded it; otherwise the row is flagged `timezone-unknown`. GPS time is always UTC.
- EXIF can be edited by anyone, so it is **not proof of authenticity**. Rows where local time and GPS time disagree are flagged `date-gps-mismatch`.
- Messaging apps (WhatsApp, Instagram) strip EXIF; such photos show `no-exif-data`.
- Exports contain GPS data: treat the files as sensitive.
