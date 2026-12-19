use std::fs;
use std::path::{Component, Path, PathBuf};

use crate::errors::ExtractionError;
use crate::file_names::{display_name, stamped_file_name};
use crate::file_validator::read_validated_image;
use crate::file_writer::write_without_overwriting;

/// A relative path coming from the folder scan must be plain names only: no `..`, no root, no drive.
fn is_plain_relative(path: &Path) -> bool {
    path.components().all(|component| matches!(component, Component::Normal(_))) && path.components().next().is_some()
}

/// Reads one scanned photo. Links are refused, the size is capped and the content must be a real image.
pub fn read_source_photo(root: &Path, relative: &Path) -> Result<Vec<u8>, ExtractionError> {
    if !is_plain_relative(relative) {
        return Err(ExtractionError::InvalidRequest);
    }
    let path = root.join(relative);
    let metadata = fs::symlink_metadata(&path).map_err(|_| ExtractionError::FileUnreadable)?;
    if !metadata.is_file() {
        return Err(ExtractionError::FileUnreadable);
    }
    read_validated_image(&path).map(|(bytes, _)| bytes)
}

/// Saves the stamped photo in `output_root`, inside the same subfolders it had in the source.
/// Never overwrites. Returns the name that was used.
pub fn write_stamped_photo(output_root: &Path, relative: &Path, extension: &str, content: &[u8]) -> Result<String, ExtractionError> {
    if !is_plain_relative(relative) || !output_root.is_dir() {
        return Err(ExtractionError::InvalidRequest);
    }
    let original_name = relative.file_name().and_then(|name| name.to_str()).ok_or(ExtractionError::InvalidRequest)?;
    let target_folder: PathBuf = output_root.join(relative.parent().unwrap_or(Path::new("")));
    fs::create_dir_all(&target_folder).map_err(|_| ExtractionError::ExportFailed)?;
    let saved = write_without_overwriting(&target_folder, &stamped_file_name(original_name, extension), content)?;
    Ok(display_name(&saved))
}

#[cfg(test)]
mod tests {
    use super::*;

    const PNG_1X1: &[u8] = &[
        0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 13, b'I', b'H', b'D', b'R', 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0, 0x1F, 0x15, 0xC4,
        0x89, 0, 0, 0, 0, b'I', b'E', b'N', b'D', 0xAE, 0x42, 0x60, 0x82,
    ];

    #[test]
    fn reads_a_real_image_inside_the_root() {
        let folder = tempfile::tempdir().unwrap();
        fs::create_dir(folder.path().join("sub")).unwrap();
        fs::write(folder.path().join("sub").join("a.png"), PNG_1X1).unwrap();
        assert_eq!(read_source_photo(folder.path(), Path::new("sub/a.png")).unwrap(), PNG_1X1);
    }

    #[test]
    fn refuses_paths_that_leave_the_root() {
        let folder = tempfile::tempdir().unwrap();
        for bad in ["../x.png", "/etc/passwd", "a/../../x.png", ""] {
            assert_eq!(read_source_photo(folder.path(), Path::new(bad)), Err(ExtractionError::InvalidRequest), "{bad}");
            assert_eq!(write_stamped_photo(folder.path(), Path::new(bad), "jpg", b"x"), Err(ExtractionError::InvalidRequest), "{bad}");
        }
    }

    #[test]
    fn refuses_files_that_are_not_images() {
        let folder = tempfile::tempdir().unwrap();
        fs::write(folder.path().join("a.png"), b"not an image").unwrap();
        assert!(read_source_photo(folder.path(), Path::new("a.png")).is_err());
    }

    #[cfg(unix)]
    #[test]
    fn refuses_a_link_swapped_in_after_the_scan() {
        let outside = tempfile::tempdir().unwrap();
        fs::write(outside.path().join("secret.png"), PNG_1X1).unwrap();
        let folder = tempfile::tempdir().unwrap();
        std::os::unix::fs::symlink(outside.path().join("secret.png"), folder.path().join("a.png")).unwrap();
        assert_eq!(read_source_photo(folder.path(), Path::new("a.png")), Err(ExtractionError::FileUnreadable));
    }

    #[test]
    fn writes_into_matching_subfolders_without_overwriting() {
        let output = tempfile::tempdir().unwrap();
        let first = write_stamped_photo(output.path(), Path::new("site/day1/IMG 1.png"), "jpg", b"one").unwrap();
        let second = write_stamped_photo(output.path(), Path::new("site/day1/IMG 1.png"), "jpg", b"two").unwrap();
        assert_eq!(first, "IMG 1-geostamp.jpg");
        assert_eq!(second, "IMG 1-geostamp-2.jpg");
        assert_eq!(fs::read(output.path().join("site/day1").join(&first)).unwrap(), b"one");
    }

    #[test]
    fn an_output_folder_that_does_not_exist_is_refused() {
        let output = tempfile::tempdir().unwrap();
        assert!(write_stamped_photo(&output.path().join("none"), Path::new("a.png"), "jpg", b"x").is_err());
    }
}
