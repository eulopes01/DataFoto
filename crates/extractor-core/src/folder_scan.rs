use std::fs;
use std::path::{Path, PathBuf};

use crate::errors::ExtractionError;

pub const MAX_SCAN_FILES: usize = 2000;
pub const MAX_SCAN_DEPTH: usize = 8;

const IMAGE_EXTENSIONS: [&str; 8] = ["jpg", "jpeg", "png", "heic", "heif", "webp", "tif", "tiff"];
const OUTPUT_MARKER: &str = "-geostamp";

fn has_image_extension(path: &Path) -> bool {
    path.extension()
        .and_then(|extension| extension.to_str())
        .is_some_and(|extension| IMAGE_EXTENSIONS.contains(&extension.to_ascii_lowercase().as_str()))
}

/// Hidden files (for example macOS `._photo.jpg`) and this app's own outputs are not photos to stamp.
fn is_ignored_name(path: &Path) -> bool {
    let Some(name) = path.file_name().and_then(|name| name.to_str()) else {
        return true;
    };
    name.starts_with('.') || path.file_stem().and_then(|stem| stem.to_str()).is_some_and(|stem| stem.contains(OUTPUT_MARKER))
}

fn is_wanted_photo(path: &Path) -> bool {
    has_image_extension(path) && !is_ignored_name(path)
}

/// Finds the photos inside `root` and its subfolders. Returns paths relative to `root`, sorted.
/// Links are never followed, hidden entries are skipped, and depth and count are capped.
pub fn scan_images(root: &Path) -> Result<Vec<PathBuf>, ExtractionError> {
    let mut found = Vec::new();
    let mut pending = vec![(PathBuf::new(), 0usize)];
    while let Some((relative_dir, depth)) = pending.pop() {
        let entries = fs::read_dir(root.join(&relative_dir)).map_err(|_| ExtractionError::FileUnreadable)?;
        for entry in entries.flatten() {
            let relative = relative_dir.join(entry.file_name());
            let Ok(kind) = entry.file_type() else { continue };
            if kind.is_dir() && depth < MAX_SCAN_DEPTH && !is_ignored_directory(&relative) {
                pending.push((relative, depth + 1));
            } else if kind.is_file() && is_wanted_photo(&relative) {
                found.push(relative);
                if found.len() > MAX_SCAN_FILES {
                    return Err(ExtractionError::FolderTooLarge);
                }
            }
        }
    }
    if found.is_empty() {
        return Err(ExtractionError::NoImagesFound);
    }
    found.sort();
    Ok(found)
}

fn is_ignored_directory(relative: &Path) -> bool {
    relative.file_name().and_then(|name| name.to_str()).is_none_or(|name| name.starts_with('.'))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn touch(root: &Path, relative: &str) {
        let path = root.join(relative);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, b"x").unwrap();
    }

    fn names(root: &Path) -> Vec<String> {
        scan_images(root).unwrap().iter().map(|path| path.to_string_lossy().replace('\\', "/")).collect()
    }

    #[test]
    fn finds_photos_in_subfolders_sorted_and_relative() {
        let folder = tempfile::tempdir().unwrap();
        for file in ["b.JPG", "a.png", "sub/c.heic", "sub/deep/d.webp", "notes.txt", "sub/e.pdf"] {
            touch(folder.path(), file);
        }
        assert_eq!(names(folder.path()), ["a.png", "b.JPG", "sub/c.heic", "sub/deep/d.webp"]);
    }

    #[test]
    fn skips_hidden_entries_and_this_apps_own_outputs() {
        let folder = tempfile::tempdir().unwrap();
        for file in ["a.jpg", "._a.jpg", ".hidden/b.jpg", "a-geostamp.jpg", "a-geostamp-2.jpg"] {
            touch(folder.path(), file);
        }
        assert_eq!(names(folder.path()), ["a.jpg"]);
    }

    #[test]
    fn an_empty_or_photo_less_folder_is_reported() {
        let folder = tempfile::tempdir().unwrap();
        touch(folder.path(), "readme.txt");
        assert_eq!(scan_images(folder.path()), Err(ExtractionError::NoImagesFound));
    }

    #[test]
    fn a_missing_folder_is_unreadable() {
        let folder = tempfile::tempdir().unwrap();
        assert_eq!(scan_images(&folder.path().join("none")), Err(ExtractionError::FileUnreadable));
    }

    #[test]
    fn too_many_photos_are_refused() {
        let folder = tempfile::tempdir().unwrap();
        for number in 0..=MAX_SCAN_FILES {
            fs::write(folder.path().join(format!("p{number}.jpg")), b"x").unwrap();
        }
        assert_eq!(scan_images(folder.path()), Err(ExtractionError::FolderTooLarge));
    }

    #[test]
    fn folders_deeper_than_the_limit_are_not_entered() {
        let folder = tempfile::tempdir().unwrap();
        let mut deep = String::new();
        for _ in 0..=MAX_SCAN_DEPTH {
            deep.push_str("d/");
        }
        touch(folder.path(), &format!("{deep}too-deep.jpg"));
        touch(folder.path(), "ok.jpg");
        assert_eq!(names(folder.path()), ["ok.jpg"]);
    }

    #[cfg(unix)]
    #[test]
    fn links_are_not_followed() {
        let outside = tempfile::tempdir().unwrap();
        touch(outside.path(), "secret.jpg");
        let folder = tempfile::tempdir().unwrap();
        touch(folder.path(), "ok.jpg");
        std::os::unix::fs::symlink(outside.path(), folder.path().join("link-dir")).unwrap();
        std::os::unix::fs::symlink(outside.path().join("secret.jpg"), folder.path().join("link.jpg")).unwrap();
        assert_eq!(names(folder.path()), ["ok.jpg"]);
    }
}
