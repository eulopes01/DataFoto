use extractor_core::batch::extract_from_bytes;
use extractor_core::model::ItemResult;
use tauri::ipc::Request;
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
