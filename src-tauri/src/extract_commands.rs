use extractor_core::batch::extract_from_bytes;
use extractor_core::errors::ExtractionError;
use extractor_core::heif_decoder::decode_heif_message;
use extractor_core::model::ItemResult;
use extractor_core::stamp_payload::read;
use tauri::ipc::{Request, Response};
use tauri::State;

use crate::command_error::CommandError;
use crate::request_parts::{batch_index_header, file_name_header, raw_body};
use crate::results_state::ResultsState;

/// EXIF of the single photo being edited. Nothing is recorded.
#[tauri::command]
pub async fn extract_exif(request: Request<'_>) -> Result<ItemResult, CommandError> {
    let file_name = file_name_header(&request)?;
    Ok(extract_from_bytes(&file_name, raw_body(&request)?))
}

/// EXIF of one photo of a batch. The result is kept in Rust for the CSV/JSON export.
#[tauri::command]
pub async fn extract_exif_batch_item(
    request: Request<'_>,
    state: State<'_, ResultsState>,
) -> Result<ItemResult, CommandError> {
    let index = batch_index_header(&request)?;
    let file_name = file_name_header(&request)?;
    let result = extract_from_bytes(&file_name, raw_body(&request)?);
    state.record(index, result.clone())?;
    Ok(result)
}

/// Decodes a HEIC photo natively, because the WebView cannot decode it on every system.
/// The answer is binary: width and height as little-endian `u32`, then RGBA bytes.
#[tauri::command]
pub async fn decode_heif_photo(request: Request<'_>) -> Result<Response, CommandError> {
    let bytes = raw_body(&request)?.to_vec();
    let message = tauri::async_runtime::spawn_blocking(move || decode_heif_message(&bytes))
        .await
        .map_err(|_| ExtractionError::ImageDecodeFailed)??;
    Ok(Response::new(message))
}

/// Gives back the stamp data hidden in a photo this app saved, so the stamp can be edited.
/// The answer is empty when the photo has none, or when what it has is damaged or belongs to another image.
#[tauri::command]
pub async fn read_stamp_payload(request: Request<'_>) -> Result<Response, CommandError> {
    let image = raw_body(&request)?.to_vec();
    let payload = tauri::async_runtime::spawn_blocking(move || read(&image))
        .await
        .map_err(|_| ExtractionError::InvalidStampData)?;
    Ok(Response::new(payload.unwrap_or_default()))
}
