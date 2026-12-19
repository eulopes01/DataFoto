use std::path::PathBuf;

use extractor_core::batch::extract_batch;
use extractor_core::export::{render, ExportFormat};
use extractor_core::file_writer::write_atomically;
use extractor_core::model::ItemResult;
use tauri::{AppHandle, State};
use tauri_plugin_dialog::{DialogExt, FilePath};

use crate::command_error::CommandError;
use crate::results_state::ResultsState;

const PHOTO_EXTENSIONS: [&str; 9] = ["jpg", "jpeg", "png", "tif", "tiff", "webp", "heic", "heif", "avif"];

/// The WebView never sends file paths: the native dialog is opened and read here, in Rust.
#[tauri::command]
pub async fn extract_photos_from_dialog(
    app: AppHandle,
    state: State<'_, ResultsState>,
) -> Result<Vec<ItemResult>, CommandError> {
    let picked = app
        .dialog()
        .file()
        .add_filter("Photos", &PHOTO_EXTENSIONS)
        .blocking_pick_files();
    let paths = picked_paths(picked);
    if paths.is_empty() {
        return Ok(Vec::new());
    }
    let results = tauri::async_runtime::spawn_blocking(move || extract_batch(&paths))
        .await
        .map_err(|_| CommandError::internal())??;
    state.replace(results.clone())?;
    Ok(results)
}

/// Returns `false` when the user cancels the save dialog.
#[tauri::command]
pub async fn export_last_results(
    app: AppHandle,
    state: State<'_, ResultsState>,
    format: ExportFormat,
) -> Result<bool, CommandError> {
    let results = state.snapshot()?;
    let content = render(format, &results)?;
    let target = app
        .dialog()
        .file()
        .set_file_name(format.default_file_name())
        .add_filter("Export", &[format.extension()])
        .blocking_save_file()
        .and_then(file_path_to_path_buf);
    let Some(target) = target else {
        return Ok(false);
    };
    write_atomically(&target, content.as_bytes())?;
    Ok(true)
}

fn picked_paths(picked: Option<Vec<FilePath>>) -> Vec<PathBuf> {
    picked
        .unwrap_or_default()
        .into_iter()
        .filter_map(file_path_to_path_buf)
        .collect()
}

fn file_path_to_path_buf(path: FilePath) -> Option<PathBuf> {
    path.into_path().ok()
}
