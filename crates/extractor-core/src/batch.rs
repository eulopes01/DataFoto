use std::path::{Path, PathBuf};

use crate::errors::ExtractionError;
use crate::exif_reader::read_exif_metadata;
use crate::file_names::display_name;
use crate::file_validator::{read_validated_image, validate_image_bytes};
use crate::model::ItemResult;

pub const MAX_BATCH_FILES: usize = 200;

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

fn try_extract(
    path: &Path,
) -> Result<(crate::model::PhotoMetadata, Vec<crate::model::Warning>), ExtractionError> {
    let (bytes, _format) = read_validated_image(path)?;
    let outcome = read_exif_metadata(&bytes)?;
    Ok((outcome.metadata, outcome.warnings))
}

/// Extracts metadata from bytes received from the WebView. The name is display-only.
pub fn extract_from_bytes(raw_file_name: &str, bytes: &[u8]) -> ItemResult {
    let file_name = display_name(raw_file_name);
    let outcome = validate_image_bytes(bytes).and_then(|_| read_exif_metadata(bytes));
    match outcome {
        Ok(read) => ItemResult {
            file_name,
            error_code: None,
            metadata: Some(read.metadata),
            warnings: read.warnings,
        },
        Err(error) => ItemResult::failure(file_name, error),
    }
}

/// Only the file name is exposed (never the directory).
fn display_file_name(path: &Path) -> String {
    display_name(&path.to_string_lossy())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    #[test]
    fn rejects_oversized_batches() {
        let paths = vec![PathBuf::from("a.jpg"); MAX_BATCH_FILES + 1];
        assert_eq!(
            extract_batch(&paths).unwrap_err(),
            ExtractionError::BatchTooLarge
        );
    }

    #[test]
    fn one_bad_file_does_not_stop_the_batch() {
        let mut valid = tempfile::Builder::new().suffix(".png").tempfile().unwrap();
        valid
            .write_all(&[0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A])
            .unwrap();
        let paths = vec![
            PathBuf::from("/nonexistent/missing.jpg"),
            valid.path().to_path_buf(),
        ];
        let results = extract_batch(&paths).unwrap();
        assert_eq!(results.len(), 2);
        assert_eq!(results[0].error_code, Some("file-unreadable"));
        assert_eq!(results[0].file_name, "missing.jpg");
        assert!(results[1].error_code.is_none() || results[1].error_code == Some("exif-corrupted"));
    }

    #[test]
    fn extract_from_bytes_reports_errors_with_a_clean_name() {
        let result = extract_from_bytes("C:\\evil\\<b>x.jpg", b"not an image");
        assert_eq!(result.error_code, Some("unsupported-format"));
        assert_eq!(result.file_name, "<b>x.jpg");
    }

    #[test]
    fn extract_from_bytes_accepts_an_image_without_exif() {
        let png = [0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A];
        let result = extract_from_bytes("a.png", &png);
        assert!(result.error_code.is_none() || result.error_code == Some("exif-corrupted"));
    }

    #[test]
    fn file_name_never_contains_directories_or_control_characters() {
        let name = display_file_name(Path::new("/secret/dir/photo\n.jpg"));
        assert_eq!(name, "photo.jpg");
    }
}
