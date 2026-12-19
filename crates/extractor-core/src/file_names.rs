const MAX_DISPLAY_CHARS: usize = 128;
const MAX_BASE_CHARS: usize = 80;
const STAMPED_SUFFIX: &str = "-geostamp";

/// Last segment of a path written with `/` or `\\`, so a name sent as text can never carry a directory.
fn last_segment(raw: &str) -> &str {
    raw.rsplit(['/', '\\']).next().unwrap_or("")
}

/// Name shown to the user: no directories, no control characters, bounded length.
pub fn display_name(raw: &str) -> String {
    let cleaned: String = last_segment(raw)
        .chars()
        .filter(|character| !character.is_control())
        .take(MAX_DISPLAY_CHARS)
        .collect();
    if cleaned.is_empty() {
        "unnamed".to_string()
    } else {
        cleaned
    }
}

fn base_without_extension(segment: &str) -> &str {
    match segment.rfind('.') {
        Some(position) if position > 0 => &segment[..position],
        _ => segment,
    }
}

fn is_allowed_character(character: char) -> bool {
    character.is_alphanumeric() || matches!(character, ' ' | '.' | '_' | '-')
}

/// Output file name built only from letters, digits, spaces and `. _ -`.
/// The caller supplies the extension, so the original one is never trusted.
pub fn stamped_file_name(raw: &str, extension: &str) -> String {
    let base: String = base_without_extension(last_segment(raw))
        .chars()
        .filter(|character| is_allowed_character(*character))
        .take(MAX_BASE_CHARS)
        .collect();
    let base = base.trim_matches(|character: char| character == '.' || character == ' ');
    let base = if base.is_empty() { "photo" } else { base };
    let base = base.strip_suffix(STAMPED_SUFFIX).filter(|rest| !rest.is_empty()).unwrap_or(base);
    format!("{base}{STAMPED_SUFFIX}.{extension}")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reopening_a_stamped_photo_does_not_pile_up_suffixes() {
        assert_eq!(stamped_file_name("beach-geostamp.jpg", "jpg"), "beach-geostamp.jpg");
        assert_eq!(stamped_file_name("-geostamp.jpg", "jpg"), "-geostamp-geostamp.jpg");
    }

    #[test]
    fn display_name_drops_directories_for_both_separators() {
        assert_eq!(display_name("/secret/dir/photo.jpg"), "photo.jpg");
        assert_eq!(display_name("C:\\Users\\me\\photo.jpg"), "photo.jpg");
    }

    #[test]
    fn display_name_removes_control_characters_and_has_fallback() {
        assert_eq!(display_name("pho\nto\u{7}.jpg"), "photo.jpg");
        assert_eq!(display_name(""), "unnamed");
        assert_eq!(display_name("dir/"), "unnamed");
    }

    #[test]
    fn stamped_name_replaces_the_extension() {
        assert_eq!(
            stamped_file_name("IMG_0001.HEIC", "jpg"),
            "IMG_0001-geostamp.jpg"
        );
        assert_eq!(
            stamped_file_name("my photo.final.png", "png"),
            "my photo.final-geostamp.png"
        );
    }

    #[test]
    fn stamped_name_blocks_traversal_and_special_characters() {
        assert_eq!(
            stamped_file_name("../../etc/passwd", "jpg"),
            "passwd-geostamp.jpg"
        );
        assert_eq!(
            stamped_file_name("a&b#c'd(e).jpg", "jpg"),
            "abcde-geostamp.jpg"
        );
        assert_eq!(stamped_file_name("..", "jpg"), "photo-geostamp.jpg");
        assert_eq!(stamped_file_name(".hidden", "jpg"), "hidden-geostamp.jpg");
        assert_eq!(stamped_file_name("", "png"), "photo-geostamp.png");
    }

    #[test]
    fn stamped_name_keeps_letters_of_any_language_and_limits_length() {
        assert_eq!(
            stamped_file_name("São Paulo ção.jpg", "jpg"),
            "São Paulo ção-geostamp.jpg"
        );
        let long = "a".repeat(500);
        assert!(stamped_file_name(&long, "jpg").chars().count() <= MAX_BASE_CHARS + 16);
    }

    #[test]
    fn stamped_name_never_collides_with_windows_reserved_names() {
        assert_eq!(stamped_file_name("CON.jpg", "jpg"), "CON-geostamp.jpg");
    }
}
