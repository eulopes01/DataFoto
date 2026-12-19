<p align="center"><img src="docs/logo.png" alt="DataFoto" width="220"></p>

# DataFoto (Photo Data Extractor)

Desktop app (Tauri 2 + TypeScript + Rust, Windows 11 and Linux) that reads **date/time, GPS coordinates, altitude and camera** from the EXIF metadata of one or many photos, shows them in a table and exports CSV/JSON. Everything runs locally: no network access.

**Stage 1 (this version):** EXIF, with the GeoStamp interface (stamp date, weekday, time, GPS and a place note onto the photo; one photo or a batch). **Stage 2 (planned):** OCR for text printed on the image, as a fallback behind the same result model (`source: "ocr"` is already reserved).

## Setup
- Node 22.12+ and Rust (stable). No environment variables are needed.
- Linux only: `sudo apt install libwebkit2gtk-4.1-dev libgtk-3-dev libsoup-3.0-dev librsvg2-dev libayatana-appindicator3-dev build-essential pkg-config`
- `npm install`

## Run
- Development: `npm run tauri dev`
- Installer: `npm run tauri build`

## Tests
- Rust core and contract: `cargo test --workspace`
- Front end: `npm test` (and `npm run typecheck`)
- Regenerate the Rust↔TypeScript contract fixture: `UPDATE_CONTRACT=1 cargo test -p extractor-core --test contract`

## Interface (GeoStamp)
Light and dark themes: the button in the header switches between them. Without a saved choice the app follows the system setting (dark if it gives none). Colors live in CSS variables in `src/ui/styles.css`; the logo has a light and a dark variant in `public/`.

Four tabs: **Dados** (fields prefilled from EXIF; editing marks them as edited), **Estilo**, **Exportar** (JPEG/PNG, quality, save) and **Lote** (several photos: EXIF table, CSV/JSON export, and the same stamp style applied to all, each with its own EXIF data). In a batch, a photo without date is never stamped with a wrong value.

### Editing a stamp you already saved
When DataFoto saves a JPEG/PNG it also hides, inside the file, the stamp settings and the original pixels the stamp covers (JPEG: private APP15 segments `DFSTAMP`; PNG: private chunk `dfSt`). Opening that file again restores the clean pixels, fills every control with the saved settings and lets you edit and save; the old stamp is replaced, not stacked.
- The picture looks like any normal photo elsewhere; other programs ignore the hidden data.
- It grows the file by the size of the covered area (limit 12 MB for that data; larger stamps are saved without it).
- Rust validates the data on write and on read (dimensions must match the real image, region inside the image, patch must be a real JPEG/PNG of the right size). Invalid or copied-over data is ignored and the photo opens as an ordinary photo.
- Only files saved by this version of DataFoto can be edited. Re-saving through other programs usually drops the hidden data. The hidden data holds the stamp text (including GPS and place), so treat the files as sensitive.
- The Share button does not embed it. In a batch, photos that already carry a stamp are stamped over, not restored.

### Logo at install and at start
The Windows installers (NSIS and MSI) use the logo in their banner and welcome images (`src-tauri/installer/*.bmp`, sizes required by Tauri: 150×57, 164×314, 493×58, 493×312). When the app opens it shows the logo on a splash for under a second, in the current theme.

## Architecture
- `crates/extractor-core` (pure Rust, no Tauri): `file_validator` + `image_dimensions` (size, magic bytes, 80 MP cap read from the header), `exif_reader`, `coordinate_parser`, `datetime_parser`, `batch`, `export` (CSV/JSON), `file_names`, `heif_decoder` (HEIC → pixels), `stamp_container` + `stamp_payload` (hidden stamp data inside JPEG/PNG), `image_output`, `file_writer` (atomic write, never overwrites).
- `src-tauri`: thin IPC shell. Photos arrive as a raw binary body; native dialogs are opened in Rust, so the WebView never sends file paths. Last results live in Rust, so exports never depend on data sent back by the WebView.
- `src` (`domain → application → infrastructure`, plus `ui`): every Rust response is validated with a strict `zod` schema; text is rendered only through `textContent`; the stamp is drawn on a `<canvas>`. The strict CSP forbids inline styles.

## Limits and notes
- Up to 200 photos per batch, 25 MB per file. Supported: JPEG, PNG, TIFF, WebP and HEIC/HEIF (the iPhone default). EXIF is read for all of them; stamping needs the image to be decoded, and HEIC is decoded natively in Rust (pure-Rust `heifer` crate, up to 50 megapixels, sRGB, rotation applied) because the WebView cannot do it on every system. AVIF: EXIF only, not stamped.
- `DateTimeOriginal` has no timezone. The offset is shown only when the camera recorded it; otherwise the row is flagged `timezone-unknown`. GPS time is always UTC.
- EXIF can be edited by anyone, so it is **not proof of authenticity**. Rows where local time and GPS time disagree are flagged `date-gps-mismatch`.
- Messaging apps (WhatsApp, Instagram) strip EXIF; such photos show `no-exif-data`.
- Exports contain GPS data: treat the files as sensitive.
- Output files are JPEG/PNG named `<name>-geostamp.<ext>`, never overwritten (`-2`, `-3`, ...). Max 100 MB per output.
- Known limitations: the Share button appears only if the WebView supports `navigator.share`; "use my GPS" depends on the WebView/OS; Inter/JetBrains Mono are not bundled (system fallback); the weekday is omitted when the date is invalid; Windows is untested; the icon is provisional; the installer is unsigned, so Windows SmartScreen will warn.
