use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};

use crate::errors::ExtractionError;

const MAX_NAME_ATTEMPTS: u32 = 999;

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

/// Saves into a folder chosen by the user, never replacing an existing file:
/// `name.jpg`, then `name-2.jpg`, `name-3.jpg`... Returns the name that was used.
pub fn write_without_overwriting(
    folder: &Path,
    file_name: &str,
    content: &[u8],
) -> Result<String, ExtractionError> {
    let is_plain_name = Path::new(file_name)
        .file_name()
        .is_some_and(|name| name == file_name);
    if !is_plain_name || !folder.is_dir() {
        return Err(ExtractionError::ExportFailed);
    }
    let free_name = first_free_name(folder, file_name).ok_or(ExtractionError::ExportFailed)?;
    write_atomically(&folder.join(&free_name), content)?;
    Ok(free_name)
}

fn first_free_name(folder: &Path, file_name: &str) -> Option<String> {
    let path = Path::new(file_name);
    let stem = path.file_stem()?.to_string_lossy().into_owned();
    let extension = path
        .extension()
        .map(|value| value.to_string_lossy().into_owned());
    (1..=MAX_NAME_ATTEMPTS)
        .map(|attempt| numbered_name(&stem, extension.as_deref(), attempt))
        .find(|candidate| fs::symlink_metadata(folder.join(candidate)).is_err())
}

fn numbered_name(stem: &str, extension: Option<&str>, attempt: u32) -> String {
    let numbered_stem = if attempt == 1 {
        stem.to_string()
    } else {
        format!("{stem}-{attempt}")
    };
    match extension {
        Some(extension) => format!("{numbered_stem}.{extension}"),
        None => numbered_stem,
    }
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
    fn folder_save_never_overwrites_existing_files() {
        let directory = tempfile::tempdir().unwrap();
        let first = write_without_overwriting(directory.path(), "a-geostamp.jpg", b"one").unwrap();
        let second = write_without_overwriting(directory.path(), "a-geostamp.jpg", b"two").unwrap();
        let third =
            write_without_overwriting(directory.path(), "a-geostamp.jpg", b"three").unwrap();
        assert_eq!(
            [first.as_str(), second.as_str(), third.as_str()],
            ["a-geostamp.jpg", "a-geostamp-2.jpg", "a-geostamp-3.jpg"]
        );
        assert_eq!(
            fs::read(directory.path().join("a-geostamp.jpg")).unwrap(),
            b"one"
        );
    }

    #[test]
    fn folder_save_rejects_names_with_directories_and_missing_folders() {
        let directory = tempfile::tempdir().unwrap();
        assert!(write_without_overwriting(directory.path(), "../escape.jpg", b"x").is_err());
        assert!(write_without_overwriting(directory.path(), "sub/escape.jpg", b"x").is_err());
        assert!(
            write_without_overwriting(Path::new("/nonexistent-dir-for-test"), "a.jpg", b"x")
                .is_err()
        );
    }

    #[test]
    fn fails_cleanly_when_directory_does_not_exist() {
        let target = Path::new("/nonexistent-dir-for-test/export.csv");
        assert_eq!(
            write_atomically(target, b"x").unwrap_err(),
            ExtractionError::ExportFailed
        );
    }
}
