use std::fs;
use std::path::Path;

use serde::{Deserialize, Serialize};

use crate::errors::ExtractionError;
use crate::file_writer::write_atomically;
use crate::style_presets::{StylePreset, validate_preset, MAX_PRESETS};

const FILE_VERSION: u32 = 1;
const MAX_FILE_BYTES: u64 = 512 * 1024;

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct PresetFile {
    version: u32,
    presets: Vec<StylePreset>,
}

/// Reads the saved styles. A missing, oversized, damaged or tampered file reads as "no styles":
/// the app keeps working, and invalid entries are never handed to the UI.
pub fn load_presets(path: &Path) -> Vec<StylePreset> {
    let Ok(metadata) = fs::symlink_metadata(path) else {
        return Vec::new();
    };
    if !metadata.is_file() || metadata.len() > MAX_FILE_BYTES {
        return Vec::new();
    }
    let Ok(bytes) = fs::read(path) else {
        return Vec::new();
    };
    let Ok(file) = serde_json::from_slice::<PresetFile>(&bytes) else {
        return Vec::new();
    };
    if file.version != FILE_VERSION || file.presets.len() > MAX_PRESETS {
        return Vec::new();
    }
    file.presets.into_iter().filter(|preset| validate_preset(preset).is_ok()).collect()
}

pub fn store_presets(path: &Path, presets: &[StylePreset]) -> Result<(), ExtractionError> {
    let file = PresetFile { version: FILE_VERSION, presets: presets.to_vec() };
    let bytes = serde_json::to_vec_pretty(&file).map_err(|_| ExtractionError::ExportFailed)?;
    if let Some(folder) = path.parent() {
        fs::create_dir_all(folder).map_err(|_| ExtractionError::ExportFailed)?;
    }
    write_atomically(path, &bytes)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::style_presets::tests_support::sample;

    #[test]
    fn saved_styles_come_back_the_same() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("data").join("presets.json");
        store_presets(&path, &[sample("A"), sample("B")]).unwrap();
        assert_eq!(load_presets(&path), vec![sample("A"), sample("B")]);
    }

    #[test]
    fn a_missing_file_means_no_styles() {
        let folder = tempfile::tempdir().unwrap();
        assert!(load_presets(&folder.path().join("none.json")).is_empty());
    }

    #[test]
    fn a_damaged_file_means_no_styles() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("presets.json");
        fs::write(&path, b"{ not json").unwrap();
        assert!(load_presets(&path).is_empty());
    }

    #[test]
    fn an_oversized_file_is_not_read() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("presets.json");
        fs::write(&path, vec![b' '; (MAX_FILE_BYTES + 1) as usize]).unwrap();
        assert!(load_presets(&path).is_empty());
    }

    #[test]
    fn invalid_entries_are_dropped_and_valid_ones_kept() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("presets.json");
        let mut bad = sample("Bad");
        bad.style.font_size = 9999.0;
        let file = PresetFile { version: FILE_VERSION, presets: vec![sample("Good"), bad] };
        fs::write(&path, serde_json::to_vec(&file).unwrap()).unwrap();
        assert_eq!(load_presets(&path), vec![sample("Good")]);
    }

    #[test]
    fn another_file_version_is_ignored() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("presets.json");
        fs::write(&path, br#"{"version":2,"presets":[]}"#).unwrap();
        assert!(load_presets(&path).is_empty());
    }
}
