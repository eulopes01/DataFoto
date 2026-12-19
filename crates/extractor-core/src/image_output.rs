use crate::errors::ExtractionError;
use crate::file_validator::{ImageFormat, detect_format};

pub const MAX_STAMPED_BYTES: usize = 100 * 1024 * 1024;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum StampedFormat {
    Jpeg,
    Png,
}

impl StampedFormat {
    pub fn extension(self) -> &'static str {
        match self {
            Self::Jpeg => "jpg",
            Self::Png => "png",
        }
    }
}

/// Only JPEG and PNG leave the app, and the type is decided by the bytes, never by a name or header.
pub fn validate_stamped_image(bytes: &[u8]) -> Result<StampedFormat, ExtractionError> {
    if bytes.is_empty() {
        return Err(ExtractionError::FileEmpty);
    }
    if bytes.len() > MAX_STAMPED_BYTES {
        return Err(ExtractionError::FileTooLarge);
    }
    match detect_format(bytes) {
        Some(ImageFormat::Jpeg) => Ok(StampedFormat::Jpeg),
        Some(ImageFormat::Png) => Ok(StampedFormat::Png),
        _ => Err(ExtractionError::UnsupportedFormat),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_jpeg_and_png_only() {
        assert_eq!(
            validate_stamped_image(&[0xFF, 0xD8, 0xFF, 0xE0]),
            Ok(StampedFormat::Jpeg)
        );
        let png = [0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A];
        assert_eq!(validate_stamped_image(&png), Ok(StampedFormat::Png));
        assert_eq!(
            validate_stamped_image(b"RIFF\0\0\0\0WEBPVP8 "),
            Err(ExtractionError::UnsupportedFormat)
        );
        assert_eq!(
            validate_stamped_image(b"<svg/>"),
            Err(ExtractionError::UnsupportedFormat)
        );
    }

    #[test]
    fn rejects_empty_and_oversized() {
        assert_eq!(validate_stamped_image(&[]), Err(ExtractionError::FileEmpty));
        let mut big = vec![0xFF, 0xD8, 0xFF];
        big.resize(MAX_STAMPED_BYTES + 1, 0);
        assert_eq!(
            validate_stamped_image(&big),
            Err(ExtractionError::FileTooLarge)
        );
    }

    #[test]
    fn extensions_match_the_format() {
        assert_eq!(StampedFormat::Jpeg.extension(), "jpg");
        assert_eq!(StampedFormat::Png.extension(), "png");
    }
}
