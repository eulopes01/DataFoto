mod command_error;
mod export_commands;
mod extract_commands;
mod output_folder_state;
mod preset_commands;
mod quick_commands;
mod quick_job_state;
mod request_parts;
mod results_state;
mod save_commands;

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(results_state::ResultsState::default())
        .manage(output_folder_state::OutputFolderState::default())
        .manage(preset_commands::PresetLock::default())
        .manage(quick_job_state::QuickJobState::default())
        .invoke_handler(tauri::generate_handler![
            extract_commands::extract_exif,
            extract_commands::extract_exif_batch_item,
            extract_commands::decode_heif_photo,
            extract_commands::read_stamp_payload,
            export_commands::export_last_results,
            save_commands::save_stamped_image,
            save_commands::choose_output_folder,
            save_commands::save_stamped_image_in_folder,
            preset_commands::list_style_presets,
            preset_commands::save_style_preset,
            preset_commands::delete_style_preset,
            quick_commands::quick_choose_source_folder,
            quick_commands::quick_choose_output_folder,
            quick_commands::quick_read_photo,
            quick_commands::quick_save_photo,
        ])
        .run(tauri::generate_context!())
        .expect("failed to start the application");
}
