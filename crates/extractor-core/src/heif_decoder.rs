use std::panic::{AssertUnwindSafe, catch_unwind};

use crate::errors::ExtractionError;
use crate::file_validator::{ImageFormat, validate_image_bytes};

/// A decoded RGBA raster is 4 bytes per pixel, so this keeps it near 200 MB.
/// It still fits a 48 MP iPhone photo (8064 x 6048).
pub const MAX_HEIF_PIXELS: u64 = 50_000_000;

const BYTES_PER_PIXEL: usize = 4;
const HEADER_BYTES: usize = 8;

/// Decodes a HEIC photo (the iPhone default) into sRGB pixels, with rotation already applied.
///
/// The WebView cannot decode HEIC on every system, so this runs natively. The message is two
/// little-endian `u32` values (width, height) followed by `width * height * 4` RGBA bytes.
pub fn decode_heif_message(bytes: &[u8]) -> Result<Vec<u8>, ExtractionError> {
    decode_heif_message_with_limit(bytes, MAX_HEIF_PIXELS)
}

fn decode_heif_message_with_limit(bytes: &[u8], max_pixels: u64) -> Result<Vec<u8>, ExtractionError> {
    if validate_image_bytes(bytes)? != ImageFormat::Heif {
        return Err(ExtractionError::UnsupportedFormat);
    }
    let image = decode_without_panic(bytes, max_pixels)?;
    Ok(build_message(image.width, image.height, &image.data))
}

/// A hostile file must never take the app down, so a panic inside the decoder becomes an error.
fn decode_without_panic(bytes: &[u8], max_pixels: u64) -> Result<heifer::Image<u8>, ExtractionError> {
    let options = heifer::Options { max_threads: 0, max_pixels };
    let outcome = catch_unwind(AssertUnwindSafe(|| heifer::decode_srgb_rgba8(bytes, &options)));
    match outcome {
        Ok(Ok(image)) if has_expected_size(&image, max_pixels) => Ok(image),
        Ok(Err(heifer::Error::Invalid(_))) | Ok(Ok(_)) | Ok(Err(_)) | Err(_) => Err(ExtractionError::ImageDecodeFailed),
    }
}

fn has_expected_size(image: &heifer::Image<u8>, max_pixels: u64) -> bool {
    let pixels = u64::from(image.width) * u64::from(image.height);
    pixels > 0 && pixels <= max_pixels && image.data.len() as u64 == pixels * BYTES_PER_PIXEL as u64
}

fn build_message(width: u32, height: u32, rgba: &[u8]) -> Vec<u8> {
    let mut message = Vec::with_capacity(HEADER_BYTES + rgba.len());
    message.extend_from_slice(&width.to_le_bytes());
    message.extend_from_slice(&height.to_le_bytes());
    message.extend_from_slice(rgba);
    message
}

#[cfg(test)]
mod tests {
    use super::*;

    const SAMPLE: &[u8] = include_bytes!("../tests/fixtures/sample.heic");

    fn header(message: &[u8]) -> (u32, u32) {
        let width = u32::from_le_bytes(message[0..4].try_into().unwrap());
        let height = u32::from_le_bytes(message[4..8].try_into().unwrap());
        (width, height)
    }

    #[test]
    fn decodes_a_heic_photo_into_rgba_pixels() {
        let message = decode_heif_message(SAMPLE).unwrap();
        assert_eq!(header(&message), (96, 64));
        assert_eq!(message.len(), HEADER_BYTES + 96 * 64 * BYTES_PER_PIXEL);
    }

    #[test]
    fn the_decoded_gradient_keeps_its_colours() {
        let message = decode_heif_message(SAMPLE).unwrap();
        let pixel = |x: usize, y: usize| &message[HEADER_BYTES + (y * 96 + x) * 4..][..4];
        let (left, right) = (pixel(2, 32), pixel(90, 32));
        assert!(right[0] > left[0] + 100, "red should grow to the right: {left:?} {right:?}");
        assert_eq!(left[3], 255);
    }

    #[test]
    fn a_jpeg_is_not_decoded_here() {
        let jpeg = [0xFF, 0xD8, 0xFF, 0xE0, 0, 0, 0, 0];
        assert_eq!(decode_heif_message(&jpeg), Err(ExtractionError::UnsupportedFormat));
    }

    #[test]
    fn empty_input_is_rejected() {
        assert_eq!(decode_heif_message(&[]), Err(ExtractionError::FileEmpty));
    }

    #[test]
    fn truncated_files_fail_cleanly() {
        for length in [12, 40, 200, SAMPLE.len() / 2, SAMPLE.len() - 1] {
            let result = decode_heif_message(&SAMPLE[..length]);
            assert_eq!(result, Err(ExtractionError::ImageDecodeFailed), "length {length}");
        }
    }

    #[test]
    fn corrupted_bytes_never_panic() {
        for position in (40..SAMPLE.len()).step_by(37) {
            let mut damaged = SAMPLE.to_vec();
            damaged[position] ^= 0xFF;
            let _ = decode_heif_message(&damaged);
        }
    }

    #[test]
    fn the_pixel_limit_is_enforced() {
        let result = decode_heif_message_with_limit(SAMPLE, 1000);
        assert_eq!(result, Err(ExtractionError::ImageDecodeFailed));
    }
}
