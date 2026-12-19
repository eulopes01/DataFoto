use std::path::PathBuf;
use std::sync::Mutex;

use extractor_core::errors::ExtractionError;
use extractor_core::preset_storage::{load_presets, store_presets};
use extractor_core::style_presets::{remove_preset, upsert_preset, StylePreset};
use serde_json::Value;
use tauri::{AppHandle, Manager, State};

use crate::command_error::CommandError;

const PRESETS_FILE_NAME: &str = "presets.json";

/// Serializes read-modify-write cycles, so two quick clicks never lose a style.
#[derive(Default)]
pub struct PresetLock(Mutex<()>);

fn presets_path(app: &AppHandle) -> Result<PathBuf, CommandError> {
    let folder = app.path().app_data_dir().map_err(|_| CommandError::internal())?;
    Ok(folder.join(PRESETS_FILE_NAME))
}

fn locked<T>(lock: &PresetLock, work: impl FnOnce() -> Result<T, CommandError>) -> Result<T, CommandError> {
    let _guard = lock.0.lock().map_err(|_| CommandError::internal())?;
    work()
}

#[tauri::command]
pub async fn list_style_presets(app: AppHandle) -> Result<Vec<StylePreset>, CommandError> {
    Ok(load_presets(&presets_path(&app)?))
}

/// Adds or replaces a style. Everything sent by the WebView is validated again here.
#[tauri::command]
pub async fn save_style_preset(app: AppHandle, lock: State<'_, PresetLock>, preset: Value) -> Result<Vec<StylePreset>, CommandError> {
    let preset: StylePreset = serde_json::from_value(preset).map_err(|_| ExtractionError::InvalidPreset)?;
    let path = presets_path(&app)?;
    locked(&lock, || {
        let mut presets = load_presets(&path);
        upsert_preset(&mut presets, preset)?;
        store_presets(&path, &presets)?;
        Ok(presets)
    })
}

#[tauri::command]
pub async fn delete_style_preset(app: AppHandle, lock: State<'_, PresetLock>, name: String) -> Result<Vec<StylePreset>, CommandError> {
    let path = presets_path(&app)?;
    locked(&lock, || {
        let mut presets = load_presets(&path);
        remove_preset(&mut presets, &name);
        store_presets(&path, &presets)?;
        Ok(presets)
    })
}
