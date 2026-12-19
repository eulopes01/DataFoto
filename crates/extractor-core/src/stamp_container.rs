use crate::errors::ExtractionError;
use crate::image_output::StampedFormat;

const JPEG_ID: &[u8; 8] = b"DFSTAMP\0";
const JPEG_CHUNK_BYTES: usize = 60_000;
const MAX_JPEG_SEGMENTS: usize = 256;
const MAX_SCANNED_SEGMENTS: usize = 4096;
/// Length field (2) + identifier + part number and part count (4).
const JPEG_SEGMENT_HEADER_BYTES: usize = 2 + JPEG_ID.len() + 4;
const PNG_SIGNATURE_BYTES: usize = 8;
const PNG_HEADER_CHUNK_END: usize = PNG_SIGNATURE_BYTES + 12 + 13;
const PNG_CHUNK_TYPE: &[u8; 4] = b"dfSt";
const MAX_PNG_CHUNKS: usize = 100_000;

/// Hides the stamp data inside the image file, in a place every viewer ignores:
/// numbered APP15 segments for JPEG, one private ancillary chunk for PNG.
pub fn embed(format: StampedFormat, image: &[u8], payload: &[u8]) -> Result<Vec<u8>, ExtractionError> {
    match format {
        StampedFormat::Jpeg => embed_jpeg(image, payload),
        StampedFormat::Png => embed_png(image, payload),
    }
}

/// Returns the hidden data, or `None` when there is none or it is damaged. A bad file never raises an error here.
pub fn extract(format: StampedFormat, image: &[u8]) -> Option<Vec<u8>> {
    match format {
        StampedFormat::Jpeg => extract_jpeg(image),
        StampedFormat::Png => extract_png(image),
    }
}

fn is_app_marker(marker: u8) -> bool {
    (0xE0..=0xEF).contains(&marker)
}

fn segment_length(image: &[u8], position: usize) -> Option<usize> {
    let bytes = image.get(position + 2..position + 4)?;
    let length = usize::from(u16::from_be_bytes([bytes[0], bytes[1]]));
    (length >= 2 && position + 2 + length <= image.len()).then_some(length)
}

/// The new segments go after the leading APPn segments (JFIF/Exif), where decoders expect metadata.
fn jpeg_insertion_point(image: &[u8]) -> Result<usize, ExtractionError> {
    if !image.starts_with(&[0xFF, 0xD8]) {
        return Err(ExtractionError::InvalidStampData);
    }
    let mut position = 2;
    while image.get(position) == Some(&0xFF) && image.get(position + 1).is_some_and(|marker| is_app_marker(*marker)) {
        let length = segment_length(image, position).ok_or(ExtractionError::InvalidStampData)?;
        position += 2 + length;
    }
    Ok(position)
}

fn jpeg_segment(index: u16, total: u16, chunk: &[u8]) -> Vec<u8> {
    let length = u16::try_from(JPEG_SEGMENT_HEADER_BYTES + chunk.len()).unwrap_or(u16::MAX);
    let mut segment = vec![0xFF, 0xEF];
    segment.extend_from_slice(&length.to_be_bytes());
    segment.extend_from_slice(JPEG_ID);
    segment.extend_from_slice(&index.to_be_bytes());
    segment.extend_from_slice(&total.to_be_bytes());
    segment.extend_from_slice(chunk);
    segment
}

fn embed_jpeg(image: &[u8], payload: &[u8]) -> Result<Vec<u8>, ExtractionError> {
    let point = jpeg_insertion_point(image)?;
    let chunks: Vec<&[u8]> = payload.chunks(JPEG_CHUNK_BYTES).collect();
    if chunks.is_empty() || chunks.len() > MAX_JPEG_SEGMENTS {
        return Err(ExtractionError::InvalidStampData);
    }
    let total = u16::try_from(chunks.len()).map_err(|_| ExtractionError::InvalidStampData)?;
    let mut output = Vec::with_capacity(image.len() + payload.len() + chunks.len() * JPEG_SEGMENT_HEADER_BYTES);
    output.extend_from_slice(&image[..point]);
    for (index, chunk) in (0u16..).zip(chunks) {
        output.extend_from_slice(&jpeg_segment(index, total, chunk));
    }
    output.extend_from_slice(&image[point..]);
    Ok(output)
}

fn read_jpeg_part(body: &[u8]) -> Option<(u16, u16, &[u8])> {
    let rest = body.strip_prefix(JPEG_ID.as_slice())?;
    let index = u16::from_be_bytes([*rest.first()?, *rest.get(1)?]);
    let total = u16::from_be_bytes([*rest.get(2)?, *rest.get(3)?]);
    Some((index, total, rest.get(4..)?))
}

fn collect_jpeg_parts(image: &[u8]) -> Option<Vec<(u16, u16, &[u8])>> {
    if !image.starts_with(&[0xFF, 0xD8]) {
        return None;
    }
    let (mut position, mut parts) = (2, Vec::new());
    for _ in 0..MAX_SCANNED_SEGMENTS {
        if image.get(position) != Some(&0xFF) {
            break;
        }
        let marker = *image.get(position + 1)?;
        if marker == 0xDA || marker == 0xD9 {
            break;
        }
        if marker == 0xFF || marker == 0x01 || (0xD0..=0xD7).contains(&marker) {
            position += if marker == 0xFF { 1 } else { 2 };
            continue;
        }
        let length = segment_length(image, position)?;
        if marker == 0xEF {
            parts.extend(read_jpeg_part(&image[position + 4..position + 2 + length]));
        }
        position += 2 + length;
    }
    Some(parts)
}

fn extract_jpeg(image: &[u8]) -> Option<Vec<u8>> {
    let mut parts = collect_jpeg_parts(image)?;
    let total = usize::from(parts.first()?.1);
    parts.sort_by_key(|part| part.0);
    let is_complete = parts.len() == total && parts.iter().enumerate().all(|(index, part)| usize::from(part.0) == index && usize::from(part.1) == total);
    is_complete.then(|| parts.iter().flat_map(|part| part.2.iter().copied()).collect())
}

fn embed_png(image: &[u8], payload: &[u8]) -> Result<Vec<u8>, ExtractionError> {
    let starts_with_header = image.len() >= PNG_HEADER_CHUNK_END && image[PNG_SIGNATURE_BYTES + 4..PNG_SIGNATURE_BYTES + 8] == *b"IHDR";
    let length = u32::try_from(payload.len()).map_err(|_| ExtractionError::InvalidStampData)?;
    if !starts_with_header || payload.is_empty() {
        return Err(ExtractionError::InvalidStampData);
    }
    let mut output = Vec::with_capacity(image.len() + payload.len() + 12);
    output.extend_from_slice(&image[..PNG_HEADER_CHUNK_END]);
    output.extend_from_slice(&length.to_be_bytes());
    output.extend_from_slice(PNG_CHUNK_TYPE);
    output.extend_from_slice(payload);
    output.extend_from_slice(&chunk_crc(PNG_CHUNK_TYPE, payload).to_be_bytes());
    output.extend_from_slice(&image[PNG_HEADER_CHUNK_END..]);
    Ok(output)
}

fn extract_png(image: &[u8]) -> Option<Vec<u8>> {
    let mut position = PNG_SIGNATURE_BYTES;
    for _ in 0..MAX_PNG_CHUNKS {
        let length = usize::try_from(u32::from_be_bytes(image.get(position..position + 4)?.try_into().ok()?)).ok()?;
        let chunk_type = image.get(position + 4..position + 8)?;
        let data_end = (position + 8).checked_add(length)?;
        let data = image.get(position + 8..data_end)?;
        let stored_crc = u32::from_be_bytes(image.get(data_end..data_end + 4)?.try_into().ok()?);
        if chunk_type == PNG_CHUNK_TYPE {
            return (stored_crc == chunk_crc(PNG_CHUNK_TYPE, data)).then(|| data.to_vec());
        }
        if chunk_type == b"IEND" {
            return None;
        }
        position = data_end + 4;
    }
    None
}

const CRC_TABLE: [u32; 256] = build_crc_table();

const fn build_crc_table() -> [u32; 256] {
    let mut table = [0u32; 256];
    let mut index = 0;
    while index < 256 {
        let mut value = index as u32;
        let mut bit = 0;
        while bit < 8 {
            value = if value & 1 == 1 { 0xEDB8_8320 ^ (value >> 1) } else { value >> 1 };
            bit += 1;
        }
        table[index] = value;
        index += 1;
    }
    table
}

fn crc32(parts: &[&[u8]]) -> u32 {
    let mut crc = 0xFFFF_FFFFu32;
    for byte in parts.iter().flat_map(|part| part.iter()) {
        crc = CRC_TABLE[usize::from((crc as u8) ^ byte)] ^ (crc >> 8);
    }
    !crc
}

fn chunk_crc(chunk_type: &[u8], data: &[u8]) -> u32 {
    crc32(&[chunk_type, data])
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_jpeg() -> Vec<u8> {
        let mut bytes = vec![0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10];
        bytes.extend_from_slice(b"JFIF\0\x01\x01\0\0\x01\0\x01\0\0");
        bytes.extend_from_slice(&[0xFF, 0xDB, 0x00, 0x03, 0x00, 0xFF, 0xDA, 0x00, 0x02, 1, 2, 3, 0xFF, 0xD9]);
        bytes
    }

    fn sample_png() -> Vec<u8> {
        let mut bytes = vec![0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 13];
        bytes.extend_from_slice(b"IHDR");
        bytes.extend_from_slice(&[0, 0, 0, 4, 0, 0, 0, 4, 8, 2, 0, 0, 0, 1, 2, 3, 4]);
        bytes.extend_from_slice(&[0, 0, 0, 0]);
        bytes.extend_from_slice(b"IEND");
        bytes.extend_from_slice(&[0xAE, 0x42, 0x60, 0x82]);
        bytes
    }

    fn payload_of(length: usize) -> Vec<u8> {
        (0..length).map(|index| (index % 251) as u8).collect()
    }

    #[test]
    fn crc32_matches_the_standard_check_value() {
        assert_eq!(crc32(&[b"123456789"]), 0xCBF4_3926);
    }

    #[test]
    fn jpeg_round_trip_with_one_and_many_segments() {
        for length in [1, 500, JPEG_CHUNK_BYTES, 200_000] {
            let payload = payload_of(length);
            let embedded = embed(StampedFormat::Jpeg, &sample_jpeg(), &payload).unwrap();
            assert_eq!(extract(StampedFormat::Jpeg, &embedded), Some(payload), "length {length}");
        }
    }

    #[test]
    fn jpeg_keeps_the_original_data_and_the_leading_jfif_segment() {
        let original = sample_jpeg();
        let embedded = embed(StampedFormat::Jpeg, &original, &payload_of(10)).unwrap();
        assert_eq!(&embedded[..20], &original[..20]);
        assert!(embedded.ends_with(&original[20..]));
    }

    #[test]
    fn png_round_trip_and_the_rest_of_the_file_is_untouched() {
        let original = sample_png();
        let payload = payload_of(70_000);
        let embedded = embed(StampedFormat::Png, &original, &payload).unwrap();
        assert_eq!(extract(StampedFormat::Png, &embedded), Some(payload));
        assert!(embedded.ends_with(&original[PNG_HEADER_CHUNK_END..]));
    }

    #[test]
    fn files_without_hidden_data_give_none() {
        assert_eq!(extract(StampedFormat::Jpeg, &sample_jpeg()), None);
        assert_eq!(extract(StampedFormat::Png, &sample_png()), None);
    }

    #[test]
    fn a_damaged_png_chunk_is_ignored() {
        let mut embedded = embed(StampedFormat::Png, &sample_png(), &payload_of(100)).unwrap();
        embedded[PNG_HEADER_CHUNK_END + 20] ^= 0xFF;
        assert_eq!(extract(StampedFormat::Png, &embedded), None);
    }

    #[test]
    fn a_jpeg_with_a_missing_segment_is_ignored() {
        let payload = payload_of(130_000);
        let embedded = embed(StampedFormat::Jpeg, &sample_jpeg(), &payload).unwrap();
        let first = 20;
        let first_length = 2 + usize::from(u16::from_be_bytes([embedded[first + 2], embedded[first + 3]]));
        let mut without_first = embedded[..first].to_vec();
        without_first.extend_from_slice(&embedded[first + first_length..]);
        assert_eq!(extract(StampedFormat::Jpeg, &without_first), None);
    }

    #[test]
    fn embedding_in_something_that_is_not_the_format_fails() {
        assert_eq!(embed(StampedFormat::Jpeg, b"not a jpeg", &[1]), Err(ExtractionError::InvalidStampData));
        assert_eq!(embed(StampedFormat::Png, b"not a png at all, but long enough to pass", &[1]), Err(ExtractionError::InvalidStampData));
        assert_eq!(embed(StampedFormat::Png, &sample_png(), &[]), Err(ExtractionError::InvalidStampData));
    }

    #[test]
    fn truncated_and_garbled_files_never_panic() {
        let embedded = embed(StampedFormat::Jpeg, &sample_jpeg(), &payload_of(5000)).unwrap();
        let png = embed(StampedFormat::Png, &sample_png(), &payload_of(5000)).unwrap();
        for length in 0..embedded.len().min(120) {
            let _ = extract(StampedFormat::Jpeg, &embedded[..length]);
        }
        for length in 0..png.len().min(120) {
            let _ = extract(StampedFormat::Png, &png[..length]);
        }
    }
}
