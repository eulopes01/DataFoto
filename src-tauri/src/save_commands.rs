use extractor_core::file_names::{display_name, stamped_file_name};
use extractor_core::file_writer::{write_atomically, write_without_overwriting};
use extractor_core::image_output::validate_stamped_image;
use extractor_core::stamp_payload::attach;
use tauri::ipc::Request;
use tauri::{AppHandle, State};
use tauri_plugin_dialog::{DialogExt, FilePath};

use crate::command_error::CommandError;
use crate::output_folder_state::OutputFolderState;
use crate::request_parts::{file_name_header, raw_body, split_payload_and_image};

/// The finished file: the image, with the stamp data hidden inside it when there is any.
fn finished_image(payload: &[u8], image: &[u8]) -> Result<Vec<u8>, CommandError> {
    if payload.is_empty() {
        return Ok(image.to_vec());
    }
    Ok(attach(image, payload)?)
}

/// Saves one stamped image through the native save dialog. Returns `false` if the user cancels.
#[tauri::command]
pub async fn save_stamped_image(app: AppHandle, request: Request<'_>) -> Result<bool, CommandError> {
    let original_name = file_name_header(&request)?;
    let (payload, image) = split_payload_and_image(&request, raw_body(&request)?)?;
    let format = validate_stamped_image(image)?;
    let bytes = finished_image(payload, image)?;
    let target = app
        .dialog()
        .file()
        .set_file_name(stamped_file_name(&original_name, format.extension()))
        .add_filter("Image", &[format.extension()])
        .blocking_save_file()
        .and_then(|path: FilePath| path.into_path().ok());
    let Some(target) = target else {
        return Ok(false);
    };
    write_atomically(&target, &bytes)?;
    Ok(true)
}

/// Lets the user pick the folder for a batch. Returns `false` if the user cancels.
#[tauri::command]
pub async fn choose_output_folder(app: AppHandle, state: State<'_, OutputFolderState>) -> Result<bool, CommandError> {
    let folder = app.dialog().file().blocking_pick_folder().and_then(|path| path.into_path().ok());
    let Some(folder) = folder else {
        return Ok(false);
    };
    state.set(folder)?;
    Ok(true)
}

/// Saves into the chosen folder without ever overwriting. Returns the file name that was used.
#[tauri::command]
pub async fn save_stamped_image_in_folder(
    request: Request<'_>,
    state: State<'_, OutputFolderState>,
) -> Result<String, CommandError> {
    let original_name = file_name_header(&request)?;
    let (payload, image) = split_payload_and_image(&request, raw_body(&request)?)?;
    let format = validate_stamped_image(image)?;
    let bytes = finished_image(payload, image)?;
    let file_name = stamped_file_name(&original_name, format.extension());
    let saved_name = write_without_overwriting(&state.get()?, &file_name, &bytes)?;
    Ok(display_name(&saved_name))
}
