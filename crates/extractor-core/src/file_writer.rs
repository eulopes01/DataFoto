use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};

use crate::errors::ExtractionError;

/// Writes the content next to the target and renames it into place, so a crash never leaves
/// a half-written export. `create_new` refuses to follow a pre-planted file or symlink.
pub fn write_atomically(target: &Path, content: &[u8]) -> Result<(), ExtractionError> {
    let temporary_path = temporary_path_for(target)?;
    let write_result = write_and_sync(&temporary_path, content);
    if write_result.is_err() {
        let _ = fs::remove_file(&temporary_path);
        return Err(ExtractionError::ExportFailed);
    }
    fs::rename(&temporary_path, target).map_err(|_| {
        let _ = fs::remove_file(&temporary_path);
        ExtractionError::ExportFailed
    })
}

fn temporary_path_for(target: &Path) -> Result<PathBuf, ExtractionError> {
    let file_name = target.file_name().ok_or(ExtractionError::ExportFailed)?;
    let mut temporary_name = file_name.to_os_string();
    temporary_name.push(format!(".{}.tmp", std::process::id()));
    Ok(target.with_file_name(temporary_name))
}

fn write_and_sync(path: &Path, content: &[u8]) -> std::io::Result<()> {
    let mut file = OpenOptions::new().write(true).create_new(true).open(path)?;
    file.write_all(content)?;
    file.sync_all()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn writes_content_and_leaves_no_temporary_file() {
        let directory = tempfile::tempdir().unwrap();
        let target = directory.path().join("export.csv");
        write_atomically(&target, b"hello").unwrap();
        assert_eq!(fs::read(&target).unwrap(), b"hello");
        assert_eq!(fs::read_dir(directory.path()).unwrap().count(), 1);
    }

    #[test]
    fn replaces_existing_file() {
        let directory = tempfile::tempdir().unwrap();
        let target = directory.path().join("export.json");
        fs::write(&target, b"old").unwrap();
        write_atomically(&target, b"new").unwrap();
        assert_eq!(fs::read(&target).unwrap(), b"new");
    }

    #[test]
    fn fails_cleanly_when_directory_does_not_exist() {
        let target = Path::new("/nonexistent-dir-for-test/export.csv");
        assert_eq!(write_atomically(target, b"x").unwrap_err(), ExtractionError::ExportFailed);
    }
}
