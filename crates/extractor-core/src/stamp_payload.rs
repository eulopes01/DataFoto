use serde::Deserialize;

use crate::errors::ExtractionError;
use crate::file_validator::{ImageFormat, MAX_PIXELS, detect_format};
use crate::image_dimensions::read_dimensions;
use crate::image_output::{StampedFormat, validate_stamped_image};
use crate::stamp_container::{embed, extract};

const FORMAT_VERSION: u8 = 1;
const LENGTH_PREFIX_BYTES: usize = 4;
pub const MAX_ENVELOPE_BYTES: usize = 16 * 1024;
pub const MAX_PATCH_BYTES: usize = 12 * 1024 * 1024;
pub const MAX_PAYLOAD_BYTES: usize = LENGTH_PREFIX_BYTES + MAX_ENVELOPE_BYTES + MAX_PATCH_BYTES;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Region {
    x: u32,
    y: u32,
    width: u32,
    height: u32,
}

/// What the file says about its own stamp. `settings` is checked in depth by the front end;
/// here it only has to be a JSON object, because this side never interprets it.
#[derive(Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
struct Envelope {
    version: u8,
    image_width: u32,
    image_height: u32,
    region: Region,
    patch_mime: String,
    settings: serde_json::Value,
}

/// Payload layout: `u32` little-endian JSON length, the JSON envelope, then the image of the covered area.
/// Both sides check it: on save so that a bug never writes junk, on open because the file is untrusted.
pub fn validate_payload(payload: &[u8], image: &[u8], format: StampedFormat) -> Result<(), ExtractionError> {
    let (envelope, patch) = split_payload(payload)?;
    check_envelope(&envelope, image, format)?;
    check_patch(&envelope, patch)
}

fn split_payload(payload: &[u8]) -> Result<(Envelope, &[u8]), ExtractionError> {
    let invalid = ExtractionError::InvalidStampData;
    if payload.len() > MAX_PAYLOAD_BYTES {
        return Err(invalid);
    }
    let length_bytes: [u8; LENGTH_PREFIX_BYTES] = payload.get(..LENGTH_PREFIX_BYTES).ok_or(invalid)?.try_into().map_err(|_| invalid)?;
    let json_length = usize::try_from(u32::from_le_bytes(length_bytes)).map_err(|_| invalid)?;
    let json_end = LENGTH_PREFIX_BYTES.checked_add(json_length).filter(|end| json_length <= MAX_ENVELOPE_BYTES && *end <= payload.len()).ok_or(invalid)?;
    let envelope: Envelope = serde_json::from_slice(&payload[LENGTH_PREFIX_BYTES..json_end]).map_err(|_| invalid)?;
    Ok((envelope, &payload[json_end..]))
}

fn check_envelope(envelope: &Envelope, image: &[u8], format: StampedFormat) -> Result<(), ExtractionError> {
    let invalid = ExtractionError::InvalidStampData;
    let image_format = match format {
        StampedFormat::Jpeg => ImageFormat::Jpeg,
        StampedFormat::Png => ImageFormat::Png,
    };
    let actual = read_dimensions(image, image_format);
    let region = &envelope.region;
    let fits_horizontally = region.x.checked_add(region.width).is_some_and(|edge| edge <= envelope.image_width);
    let fits_vertically = region.y.checked_add(region.height).is_some_and(|edge| edge <= envelope.image_height);
    let is_valid = envelope.version == FORMAT_VERSION
        && envelope.settings.is_object()
        && actual == Some((envelope.image_width, envelope.image_height))
        && region.width > 0
        && region.height > 0
        && fits_horizontally
        && fits_vertically
        && u64::from(envelope.image_width) * u64::from(envelope.image_height) <= MAX_PIXELS;
    if is_valid { Ok(()) } else { Err(invalid) }
}

/// The covered-area image must be a real JPEG/PNG of exactly the declared size, read from its header before anything decodes it.
fn check_patch(envelope: &Envelope, patch: &[u8]) -> Result<(), ExtractionError> {
    let invalid = ExtractionError::InvalidStampData;
    if patch.is_empty() || patch.len() > MAX_PATCH_BYTES {
        return Err(invalid);
    }
    let patch_format = detect_format(patch);
    let mime_matches = matches!(
        (patch_format, envelope.patch_mime.as_str()),
        (Some(ImageFormat::Jpeg), "image/jpeg") | (Some(ImageFormat::Png), "image/png")
    );
    let dimensions = patch_format.and_then(|detected| read_dimensions(patch, detected));
    if mime_matches && dimensions == Some((envelope.region.width, envelope.region.height)) { Ok(()) } else { Err(invalid) }
}

/// Puts the stamp data into a finished image, after checking that both are sound.
pub fn attach(image: &[u8], payload: &[u8]) -> Result<Vec<u8>, ExtractionError> {
    let format = validate_stamped_image(image)?;
    validate_payload(payload, image, format)?;
    embed(format, image, payload)
}

/// The stamp data of an image, if it has valid data that belongs to this very image.
pub fn read(image: &[u8]) -> Option<Vec<u8>> {
    let format = validate_stamped_image(image).ok()?;
    let payload = extract(format, image)?;
    validate_payload(&payload, image, format).ok()?;
    Some(payload)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn png(width: u32, height: u32) -> Vec<u8> {
        let mut bytes = vec![0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 13];
        bytes.extend_from_slice(b"IHDR");
        bytes.extend_from_slice(&width.to_be_bytes());
        bytes.extend_from_slice(&height.to_be_bytes());
        bytes.extend_from_slice(&[8, 2, 0, 0, 0, 0, 0, 0, 0]);
        bytes.extend_from_slice(&[0, 0, 0, 0]);
        bytes.extend_from_slice(b"IEND\xAE\x42\x60\x82");
        bytes
    }

    fn jpeg(width: u16, height: u16) -> Vec<u8> {
        let mut bytes = vec![0xFF, 0xD8, 0xFF, 0xC0, 0x00, 0x11, 8];
        bytes.extend_from_slice(&height.to_be_bytes());
        bytes.extend_from_slice(&width.to_be_bytes());
        bytes.extend_from_slice(&[3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1, 0xFF, 0xD9]);
        bytes
    }

    fn envelope_json(width: u32, height: u32, region: (u32, u32, u32, u32), mime: &str) -> String {
        format!(
            r#"{{"version":1,"imageWidth":{width},"imageHeight":{height},"region":{{"x":{},"y":{},"width":{},"height":{}}},"patchMime":"{mime}","settings":{{"position":"bl"}}}}"#,
            region.0, region.1, region.2, region.3
        )
    }

    fn payload(json: &str, patch: &[u8]) -> Vec<u8> {
        let mut bytes = u32::try_from(json.len()).unwrap().to_le_bytes().to_vec();
        bytes.extend_from_slice(json.as_bytes());
        bytes.extend_from_slice(patch);
        bytes
    }

    fn good_payload() -> Vec<u8> {
        payload(&envelope_json(200, 100, (10, 60, 50, 30), "image/png"), &png(50, 30))
    }

    #[test]
    fn a_valid_payload_survives_a_jpeg_and_a_png_round_trip() {
        for image in [jpeg(200, 100), png(200, 100)] {
            let attached = attach(&image, &good_payload()).unwrap();
            assert_eq!(read(&attached), Some(good_payload()));
        }
    }

    #[test]
    fn images_without_stamp_data_read_as_none() {
        assert_eq!(read(&jpeg(200, 100)), None);
        assert_eq!(read(&png(200, 100)), None);
        assert_eq!(read(b"RIFF....WEBPVP8 "), None);
    }

    #[test]
    fn data_copied_to_an_image_of_another_size_is_ignored() {
        let attached = attach(&png(200, 100), &good_payload()).unwrap();
        let mut resized = attached.clone();
        resized[19] = 201;
        assert_eq!(read(&resized), None);
        assert_eq!(attach(&png(300, 100), &good_payload()), Err(ExtractionError::InvalidStampData));
    }

    #[test]
    fn a_region_outside_the_image_is_rejected() {
        let outside = payload(&envelope_json(200, 100, (180, 60, 50, 30), "image/png"), &png(50, 30));
        assert_eq!(attach(&png(200, 100), &outside), Err(ExtractionError::InvalidStampData));
        let overflow = payload(&envelope_json(200, 100, (u32::MAX, 0, 50, 30), "image/png"), &png(50, 30));
        assert_eq!(attach(&png(200, 100), &overflow), Err(ExtractionError::InvalidStampData));
    }

    #[test]
    fn the_covered_area_image_must_match_its_declared_size_and_type() {
        let json = envelope_json(200, 100, (10, 60, 50, 30), "image/png");
        assert!(attach(&png(200, 100), &payload(&json, &png(51, 30))).is_err());
        assert!(attach(&png(200, 100), &payload(&json, &jpeg(50, 30))).is_err());
        assert!(attach(&png(200, 100), &payload(&json, b"not an image")).is_err());
        assert!(attach(&png(200, 100), &payload(&json, &[])).is_err());
    }

    #[test]
    fn malformed_envelopes_are_rejected() {
        let image = png(200, 100);
        let good = envelope_json(200, 100, (10, 60, 50, 30), "image/png");
        let bad_inputs = [
            good.replace(r#""version":1"#, r#""version":2"#),
            good.replace(r#""settings":{"position":"bl"}"#, r#""settings":[]"#),
            good.replace(r#""settings""#, r#""extra":1,"settings""#),
            good.replace("50,\"height\":30", "0,\"height\":30"),
            "not json".to_string(),
        ];
        for json in bad_inputs {
            assert!(attach(&image, &payload(&json, &png(50, 30))).is_err(), "{json}");
        }
    }

    #[test]
    fn length_prefixes_that_lie_are_rejected() {
        let image = png(200, 100);
        assert!(attach(&image, &[]).is_err());
        assert!(attach(&image, &[1, 2]).is_err());
        assert!(attach(&image, &u32::MAX.to_le_bytes()).is_err());
        let mut too_long = good_payload();
        too_long[..4].copy_from_slice(&1_000_000u32.to_le_bytes());
        assert!(attach(&image, &too_long).is_err());
    }

    #[test]
    fn oversized_payloads_are_rejected() {
        let huge = vec![0u8; MAX_PAYLOAD_BYTES + 1];
        assert!(attach(&png(200, 100), &huge).is_err());
    }
}
