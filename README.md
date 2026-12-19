<p align="center"><img src="docs/logo.png" alt="DataFoto" width="220"></p>

# DataFoto (Photo Data Extractor)

Desktop app (Tauri 2 + TypeScript + Rust, Windows 11 and Linux) that reads **date/time, GPS coordinates, altitude and camera** from the EXIF metadata of one or many photos, shows them in a table and exports CSV/JSON. Everything runs locally: no network access.

**Stage 1 (this version):** EXIF, with the GeoStamp interface (stamp date, weekday, time, GPS and a place note onto the photo; one photo or a batch). **Stage 2 (planned):** OCR for text printed on the image, as a fallback behind the same result model (`source: "ocr"` is already reserved).

## Download
Get the installers only from the repository's **Releases** page. Each release lists a `SHA256SUMS.txt`; compare it with the SHA-256 of the file you downloaded (Windows: `Get-FileHash <file> -Algorithm SHA256`; Linux: `sha256sum <file>`) before installing. Files from the Actions tab, from other sites or sent by message are not official. Pull requests are built and tested but never produce downloadable installers.

The Windows installers are not signed yet, so SmartScreen warns on first run: check the SHA-256, then choose "More info" and "Run anyway".

### For maintainers: publishing a release
1. Set the same version in `src-tauri/tauri.conf.json`, `package.json` and the `Cargo.toml` files, and commit.
2. Push a tag with that version: `git tag v0.1.0 && git push origin v0.1.0`.
3. The *Release* workflow builds everything and creates a **draft** release with the installers and `SHA256SUMS.txt`. Check it, then publish it on GitHub.

The tag must match the app version or the workflow stops. When a signing certificate exists, put its secrets only in the release workflow and never in pull-request workflows.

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

### Editing a stamp you already saved (off by default)
In the **Exportar** tab, *Permitir editar o carimbo depois* is **off by default**. When it is on, DataFoto hides inside the saved JPEG/PNG the stamp settings and the original pixels the stamp covers (JPEG: private APP15 segments `DFSTAMP`; PNG: private chunk `dfSt`). Opening that file again restores the clean pixels, fills every control with the saved settings and lets you edit and save; the old stamp is replaced, not stacked. The switch applies to single photos, Lote and Quick Stamp. Saved styles never carry it.
- **Privacy:** the hidden data contains the photo's own pixels under the stamp, and anyone who has the file (and this open-source code) can recover them. Leave it off for photos that will be published or shared. With it off, the file holds no hidden data at all.
- Reopening a file that has the data turns the switch on, so saving keeps it editable until you turn it off.
- It grows the file by the size of the covered area (limit 12 MB for that data; larger stamps are saved without it).
- Rust validates the data on write and on read (dimensions must match the real image, region inside the image, patch must be a real JPEG/PNG of the right size). Invalid or copied-over data is ignored and the photo opens as an ordinary photo.
- Only files saved with the switch on can be edited. Re-saving through other programs usually drops the hidden data. The hidden data also holds the stamp text (including GPS and place), so treat those files as sensitive.
- The Share button never embeds it. In a batch, photos that already carry a stamp are stamped over, not restored.

### Saved styles
In the **Estilo** tab, *Estilos salvos* keeps named looks: position, alignment, background, font, color, sizes, date/time/coordinate formats, which fields show, the Local text and the output format. Date, time and GPS are never part of a style: they come from each photo.
- Stored in `presets.json` in the app's data folder (Linux: `~/.local/share/dev.photodataextractor.app/`; Windows: `%APPDATA%\dev.photodataextractor.app\`). To move styles to another computer, copy that file.
- Rust validates every style again before saving (name 1 to 40 characters, up to 50 styles, same ranges as the sliders). A damaged or tampered file reads as "no styles"; invalid entries are dropped.
- Saving with an existing name (any letter case) replaces it. Delete asks for a second click.

### Quick Stamp (tab "Rápido")
Pick a style (or the current one), then **Escolher pastas e carimbar**: choose the folder with the photos (subfolders included) and the folder to save into. Each photo is stamped with its own EXIF date and GPS, and the subfolder structure is recreated in the output folder.
- Photos with no date in the EXIF are **skipped and listed** (never stamped with a guessed date). Photos that fail are listed with a plain reason. You can cancel at any time.
- Output names are `<name>-geostamp.<ext>`, never overwriting (`-2`, `-3`). Files already named `*-geostamp*` and hidden files or folders are ignored, so running again does not stamp outputs.
- The WebView never sees paths: Rust scans the folder, refuses links, and the WebView refers to photos by number. Limits: 2000 photos, 8 levels of subfolders, 25 MB per photo.
- Saved files carry the hidden edit data only if *Permitir editar o carimbo depois* is on in the Exportar tab (off by default).
- One photo at a time (the stamp is drawn in the WebView), so very large folders take a while.

### Logo at install and at start
The Windows installers (NSIS and MSI) use the logo in their banner and welcome images (`src-tauri/installer/*.bmp`, sizes required by Tauri: 150×57, 164×314, 493×58, 493×312). When the app opens it shows the logo on a splash for under a second, in the current theme.

## Architecture
- `crates/extractor-core` (pure Rust, no Tauri): `file_validator` + `image_dimensions` (size, magic bytes, 80 MP cap read from the header), `exif_reader`, `coordinate_parser`, `datetime_parser`, `batch`, `export` (CSV/JSON), `file_names`, `heif_decoder` (HEIC → pixels), `stamp_container` + `stamp_payload` (hidden stamp data inside JPEG/PNG), `style_presets` + `preset_storage` (saved styles), `folder_scan` + `quick_files` (Quick Stamp), `image_output`, `file_writer` (atomic write, never overwrites).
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

## License
MIT, see [LICENSE](LICENSE). Third-party dependencies keep their own licenses. Note that HEVC (used by HEIC photos) is covered by patents in some countries; anyone distributing or using the HEIC decoding is responsible for any licensing it requires.
