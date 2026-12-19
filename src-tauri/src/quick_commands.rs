use extractor_core::folder_scan::scan_images;
use extractor_core::image_output::validate_stamped_image;
use extractor_core::quick_files::{read_source_photo, write_stamped_photo};
use extractor_core::stamp_payload::attach;
use serde::Serialize;
use tauri::ipc::{Request, Response};
use tauri::{AppHandle, State};
use tauri_plugin_dialog::DialogExt;

use crate::command_error::CommandError;
use crate::quick_job_state::QuickJobState;
use crate::request_parts::{batch_index_header, raw_body, split_payload_and_image};

#[derive(Serialize)]
pub struct QuickScan {
    /// Paths relative to the chosen folder, written with `/`. Shown to the user; never sent back.
    names: Vec<String>,
}

fn pick_folder(app: &AppHandle) -> Option<std::path::PathBuf> {
    app.dialog().file().blocking_pick_folder().and_then(|path| path.into_path().ok())
}

fn display_path(path: &std::path::Path) -> String {
    path.components().map(|part| part.as_os_str().to_string_lossy().into_owned()).collect::<Vec<_>>().join("/")
}

async fn blocking<T: Send + 'static>(work: impl FnOnce() -> Result<T, CommandError> + Send + 'static) -> Result<T, CommandError> {
    tauri::async_runtime::spawn_blocking(work).await.map_err(|_| CommandError::internal())?
}

/// Lets the user pick the folder with the photos and scans it (subfolders included). `None` if the user cancels.
#[tauri::command]
pub async fn quick_choose_source_folder(app: AppHandle, state: State<'_, QuickJobState>) -> Result<Option<QuickScan>, CommandError> {
    let Some(root) = pick_folder(&app) else {
        return Ok(None);
    };
    let scan_root = root.clone();
    let photos = blocking(move || Ok(scan_images(&scan_root)?)).await?;
    let names = photos.iter().map(|path| display_path(path)).collect();
    state.start(root, photos)?;
    Ok(Some(QuickScan { names }))
}

/// Lets the user pick where the stamped photos are saved. Returns `false` if the user cancels.
#[tauri::command]
pub async fn quick_choose_output_folder(app: AppHandle, state: State<'_, QuickJobState>) -> Result<bool, CommandError> {
    state.snapshot()?;
    let Some(folder) = pick_folder(&app) else {
        return Ok(false);
    };
    state.set_output(folder)?;
    Ok(true)
}

/// Gives the bytes of one scanned photo, by its number in the scan.
#[tauri::command]
pub async fn quick_read_photo(state: State<'_, QuickJobState>, index: usize) -> Result<Response, CommandError> {
    let job = state.snapshot()?;
    let relative = job.photo(index)?.clone();
    let bytes = blocking(move || Ok(read_source_photo(&job.source_root, &relative)?)).await?;
    Ok(Response::new(bytes))
}

/// Saves the stamped version of one scanned photo. Its name and subfolder come from the scan, never from the WebView.
#[tauri::command]
pub async fn quick_save_photo(request: Request<'_>, state: State<'_, QuickJobState>) -> Result<String, CommandError> {
    let index = batch_index_header(&request)?;
    let (payload, image) = split_payload_and_image(&request, raw_body(&request)?)?;
    let format = validate_stamped_image(image)?;
    let content = if payload.is_empty() { image.to_vec() } else { attach(image, payload)? };
    let job = state.snapshot()?;
    let (relative, output) = (job.photo(index)?.clone(), job.output()?.clone());
    blocking(move || Ok(write_stamped_photo(&output, &relative, format.extension(), &content)?)).await
}
