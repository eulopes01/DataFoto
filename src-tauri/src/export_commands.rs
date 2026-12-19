use extractor_core::export::{render, ExportFormat};
use extractor_core::file_writer::write_atomically;
use tauri::{AppHandle, State};
use tauri_plugin_dialog::{DialogExt, FilePath};

use crate::command_error::CommandError;
use crate::results_state::ResultsState;

/// Returns `false` when the user cancels the save dialog.
#[tauri::command]
pub async fn export_last_results(
    app: AppHandle,
    state: State<'_, ResultsState>,
    format: ExportFormat,
) -> Result<bool, CommandError> {
    let content = render(format, &state.snapshot()?)?;
    let target = app
        .dialog()
        .file()
        .set_file_name(format.default_file_name())
        .add_filter("Export", &[format.extension()])
        .blocking_save_file()
        .and_then(|path: FilePath| path.into_path().ok());
    let Some(target) = target else {
        return Ok(false);
    };
    write_atomically(&target, content.as_bytes())?;
    Ok(true)
}
