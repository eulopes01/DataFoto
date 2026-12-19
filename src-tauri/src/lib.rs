mod commands;
mod command_error;
mod results_state;

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(results_state::ResultsState::default())
        .invoke_handler(tauri::generate_handler![
            commands::extract_photos_from_dialog,
            commands::export_last_results,
        ])
        .run(tauri::generate_context!())
        .expect("failed to start the application");
}
