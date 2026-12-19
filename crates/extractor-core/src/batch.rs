use std::path::{Path, PathBuf};

use crate::errors::ExtractionError;
use crate::exif_reader::read_exif_metadata;
use crate::file_validator::read_validated_image;
use crate::model::ItemResult;

pub const MAX_BATCH_FILES: usize = 200;
const MAX_FILE_NAME_CHARS: usize = 128;

/// Extracts metadata from every path. One failing photo never stops the others.
pub fn extract_batch(paths: &[PathBuf]) -> Result<Vec<ItemResult>, ExtractionError> {
    if paths.len() > MAX_BATCH_FILES {
        return Err(ExtractionError::BatchTooLarge);
    }
    Ok(paths.iter().map(|path| extract_single(path)).collect())
}

pub fn extract_single(path: &Path) -> ItemResult {
    let file_name = display_file_name(path);
    match try_extract(path) {
        Ok((metadata, warnings)) => ItemResult {
            file_name,
            error_code: None,
            metadata: Some(metadata),
            warnings,
        },
        Err(error) => ItemResult::failure(file_name, error),
    }
}

fn try_extract(path: &Path) -> Result<(crate::model::PhotoMetadata, Vec<crate::model::Warning>), ExtractionError> {
    let (bytes, _format) = read_validated_image(path)?;
    let outcome = read_exif_metadata(&bytes)?;
    Ok((outcome.metadata, outcome.warnings))
}

/// Only the file name is exposed (never the directory), cleaned of control characters.
fn display_file_name(path: &Path) -> String {
    let raw = path.file_name().map(|name| name.to_string_lossy().into_owned());
    let cleaned: String = raw
        .unwrap_or_default()
        .chars()
        .filter(|character| !character.is_control())
        .take(MAX_FILE_NAME_CHARS)
        .collect();
    if cleaned.is_empty() { "unnamed".to_string() } else { cleaned }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    #[test]
    fn rejects_oversized_batches() {
        let paths = vec![PathBuf::from("a.jpg"); MAX_BATCH_FILES + 1];
        assert_eq!(extract_batch(&paths).unwrap_err(), ExtractionError::BatchTooLarge);
    }

    #[test]
    fn one_bad_file_does_not_stop_the_batch() {
        let mut valid = tempfile::Builder::new().suffix(".png").tempfile().unwrap();
        valid.write_all(&[0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A]).unwrap();
        let paths = vec![PathBuf::from("/nonexistent/missing.jpg"), valid.path().to_path_buf()];
        let results = extract_batch(&paths).unwrap();
        assert_eq!(results.len(), 2);
        assert_eq!(results[0].error_code, Some("file-unreadable"));
        assert_eq!(results[0].file_name, "missing.jpg");
        assert!(results[1].error_code.is_none() || results[1].error_code == Some("exif-corrupted"));
    }

    #[test]
    fn file_name_never_contains_directories_or_control_characters() {
        let name = display_file_name(Path::new("/secret/dir/photo\n.jpg"));
        assert_eq!(name, "photo.jpg");
    }
}
