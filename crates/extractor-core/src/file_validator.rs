use std::fs::File;
use std::io::Read;
use std::path::Path;

use crate::errors::ExtractionError;
use crate::image_dimensions::read_dimensions;

pub const MAX_FILE_BYTES: u64 = 25 * 1024 * 1024;
pub const MAX_PIXELS: u64 = 80_000_000;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ImageFormat {
    Jpeg,
    Png,
    Tiff,
    Webp,
    Heif,
}

/// Reads the file with a hard size cap, then checks its magic bytes.
/// The file extension is never trusted.
pub fn read_validated_image(path: &Path) -> Result<(Vec<u8>, ImageFormat), ExtractionError> {
    let file = File::open(path).map_err(|_| ExtractionError::FileUnreadable)?;
    let mut bytes = Vec::new();
    file.take(MAX_FILE_BYTES + 1)
        .read_to_end(&mut bytes)
        .map_err(|_| ExtractionError::FileUnreadable)?;
    let format = validate_image_bytes(&bytes)?;
    Ok((bytes, format))
}

/// Same checks for bytes that did not come from a path (for example, sent by the WebView).
pub fn validate_image_bytes(bytes: &[u8]) -> Result<ImageFormat, ExtractionError> {
    if bytes.is_empty() {
        return Err(ExtractionError::FileEmpty);
    }
    if bytes.len() as u64 > MAX_FILE_BYTES {
        return Err(ExtractionError::FileTooLarge);
    }
    let format = detect_format(bytes).ok_or(ExtractionError::UnsupportedFormat)?;
    reject_oversized_dimensions(bytes, format)?;
    Ok(format)
}

fn reject_oversized_dimensions(bytes: &[u8], format: ImageFormat) -> Result<(), ExtractionError> {
    match read_dimensions(bytes, format) {
        Some((width, height)) if u64::from(width) * u64::from(height) > MAX_PIXELS => {
            Err(ExtractionError::ImageTooLarge)
        }
        _ => Ok(()),
    }
}

pub fn detect_format(bytes: &[u8]) -> Option<ImageFormat> {
    if bytes.starts_with(&[0xFF, 0xD8, 0xFF]) {
        return Some(ImageFormat::Jpeg);
    }
    if bytes.starts_with(&[0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A]) {
        return Some(ImageFormat::Png);
    }
    if bytes.starts_with(b"II*\0") || bytes.starts_with(b"MM\0*") {
        return Some(ImageFormat::Tiff);
    }
    if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        return Some(ImageFormat::Webp);
    }
    if is_heif(bytes) {
        return Some(ImageFormat::Heif);
    }
    None
}

fn is_heif(bytes: &[u8]) -> bool {
    const BRANDS: [&[u8]; 6] = [b"heic", b"heix", b"mif1", b"msf1", b"heim", b"avif"];
    bytes.len() >= 12 && &bytes[4..8] == b"ftyp" && BRANDS.contains(&&bytes[8..12])
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    fn write_temp(content: &[u8]) -> tempfile::NamedTempFile {
        let mut file = tempfile::NamedTempFile::new().unwrap();
        file.write_all(content).unwrap();
        file
    }

    #[test]
    fn detects_supported_formats_by_magic_bytes() {
        assert_eq!(
            detect_format(&[0xFF, 0xD8, 0xFF, 0xE0]),
            Some(ImageFormat::Jpeg)
        );
        assert_eq!(detect_format(b"II*\0rest"), Some(ImageFormat::Tiff));
        assert_eq!(
            detect_format(b"RIFF\0\0\0\0WEBPVP8 "),
            Some(ImageFormat::Webp)
        );
        assert_eq!(
            detect_format(b"\0\0\0\x18ftypheic"),
            Some(ImageFormat::Heif)
        );
    }

    #[test]
    fn rejects_text_disguised_as_image() {
        let file = write_temp(b"<svg onload=alert(1)></svg>");
        let result = read_validated_image(file.path());
        assert_eq!(result.unwrap_err(), ExtractionError::UnsupportedFormat);
    }

    #[test]
    fn rejects_a_tiny_png_that_declares_a_gigantic_image() {
        let mut bomb = vec![0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 13];
        bomb.extend(b"IHDR");
        bomb.extend(60_000u32.to_be_bytes());
        bomb.extend(60_000u32.to_be_bytes());
        assert_eq!(
            validate_image_bytes(&bomb),
            Err(ExtractionError::ImageTooLarge)
        );
    }

    #[test]
    fn accepts_a_png_within_the_pixel_limit() {
        let mut png = vec![0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 13];
        png.extend(b"IHDR");
        png.extend(8_000u32.to_be_bytes());
        png.extend(8_000u32.to_be_bytes());
        assert_eq!(validate_image_bytes(&png), Ok(ImageFormat::Png));
    }

    #[test]
    fn rejects_empty_file() {
        let file = write_temp(b"");
        assert_eq!(
            read_validated_image(file.path()).unwrap_err(),
            ExtractionError::FileEmpty
        );
    }

    #[test]
    fn rejects_missing_file_without_leaking_path() {
        let error = read_validated_image(Path::new("/nonexistent/photo.jpg")).unwrap_err();
        assert_eq!(error.code(), "file-unreadable");
    }

    #[test]
    fn rejects_file_over_size_limit() {
        let mut content = vec![0xFF, 0xD8, 0xFF];
        content.resize(MAX_FILE_BYTES as usize + 1, 0);
        let file = write_temp(&content);
        assert_eq!(
            read_validated_image(file.path()).unwrap_err(),
            ExtractionError::FileTooLarge
        );
    }
}
