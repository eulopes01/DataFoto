use crate::file_validator::ImageFormat;

/// Reads width and height from the file header without decoding any pixels.
/// Used to refuse "decompression bombs": tiny files that declare a gigantic image.
/// TIFF and HEIF are not inspected.
pub fn read_dimensions(bytes: &[u8], format: ImageFormat) -> Option<(u32, u32)> {
    match format {
        ImageFormat::Jpeg => jpeg_dimensions(bytes),
        ImageFormat::Png => png_dimensions(bytes),
        ImageFormat::Webp => webp_dimensions(bytes),
        ImageFormat::Tiff | ImageFormat::Heif => None,
    }
}

fn be_u16(bytes: &[u8], at: usize) -> Option<u32> {
    let pair = bytes.get(at..at + 2)?;
    Some(u32::from(u16::from_be_bytes([pair[0], pair[1]])))
}

fn le_u16(bytes: &[u8], at: usize) -> Option<u32> {
    let pair = bytes.get(at..at + 2)?;
    Some(u32::from(u16::from_le_bytes([pair[0], pair[1]])))
}

fn le_u24(bytes: &[u8], at: usize) -> Option<u32> {
    let triple = bytes.get(at..at + 3)?;
    Some(u32::from(triple[0]) | u32::from(triple[1]) << 8 | u32::from(triple[2]) << 16)
}

fn is_start_of_frame(marker: u8) -> bool {
    matches!(marker, 0xC0..=0xCF) && !matches!(marker, 0xC4 | 0xC8 | 0xCC)
}

fn jpeg_dimensions(bytes: &[u8]) -> Option<(u32, u32)> {
    let mut position = 2;
    while position + 4 <= bytes.len() {
        if bytes[position] != 0xFF {
            return None;
        }
        let marker = bytes[position + 1];
        if marker == 0xFF {
            position += 1;
            continue;
        }
        if is_start_of_frame(marker) {
            return Some((be_u16(bytes, position + 7)?, be_u16(bytes, position + 5)?));
        }
        if marker == 0xDA {
            return None;
        }
        position += 2 + if has_no_length(marker) {
            0
        } else {
            be_u16(bytes, position + 2)? as usize
        };
    }
    None
}

fn has_no_length(marker: u8) -> bool {
    matches!(marker, 0x01 | 0xD0..=0xD9)
}

fn png_dimensions(bytes: &[u8]) -> Option<(u32, u32)> {
    if bytes.get(12..16)? != b"IHDR" {
        return None;
    }
    let width = u32::from_be_bytes(bytes.get(16..20)?.try_into().ok()?);
    let height = u32::from_be_bytes(bytes.get(20..24)?.try_into().ok()?);
    Some((width, height))
}

fn webp_dimensions(bytes: &[u8]) -> Option<(u32, u32)> {
    match bytes.get(12..16)? {
        b"VP8X" => Some((le_u24(bytes, 24)? + 1, le_u24(bytes, 27)? + 1)),
        b"VP8L" => webp_lossless_dimensions(bytes),
        b"VP8 " => Some((le_u16(bytes, 26)? & 0x3FFF, le_u16(bytes, 28)? & 0x3FFF)),
        _ => None,
    }
}

fn webp_lossless_dimensions(bytes: &[u8]) -> Option<(u32, u32)> {
    let packed = bytes.get(21..25)?;
    let bits = u32::from_le_bytes([packed[0], packed[1], packed[2], packed[3]]);
    Some(((bits & 0x3FFF) + 1, ((bits >> 14) & 0x3FFF) + 1))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn jpeg_with_frame(width: u16, height: u16) -> Vec<u8> {
        let mut bytes = vec![0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x04, 0x00, 0x00];
        bytes.extend([0xFF, 0xC0, 0x00, 0x11, 0x08]);
        bytes.extend(height.to_be_bytes());
        bytes.extend(width.to_be_bytes());
        bytes
    }

    fn png_with_size(width: u32, height: u32) -> Vec<u8> {
        let mut bytes = vec![0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 13];
        bytes.extend(b"IHDR");
        bytes.extend(width.to_be_bytes());
        bytes.extend(height.to_be_bytes());
        bytes
    }

    #[test]
    fn reads_jpeg_dimensions_after_other_segments() {
        assert_eq!(
            read_dimensions(&jpeg_with_frame(4000, 3000), ImageFormat::Jpeg),
            Some((4000, 3000))
        );
    }

    #[test]
    fn reads_png_dimensions() {
        assert_eq!(
            read_dimensions(&png_with_size(65535, 65535), ImageFormat::Png),
            Some((65535, 65535))
        );
    }

    #[test]
    fn reads_the_three_webp_flavours() {
        let mut vp8x = b"RIFF\0\0\0\0WEBPVP8X\x0a\0\0\0\0\0\0\0".to_vec();
        vp8x.extend([0x9F, 0x0F, 0x00, 0xFF, 0x0B, 0x00]);
        assert_eq!(
            read_dimensions(&vp8x, ImageFormat::Webp),
            Some((4000, 3072))
        );
        let mut vp8l = b"RIFF\0\0\0\0WEBPVP8L\0\0\0\0\x2f".to_vec();
        vp8l.extend(((99u32) | (49u32 << 14)).to_le_bytes());
        assert_eq!(read_dimensions(&vp8l, ImageFormat::Webp), Some((100, 50)));
        let mut vp8 = b"RIFF\0\0\0\0WEBPVP8 \0\0\0\0\0\0\0\x9d\x01\x2a".to_vec();
        vp8.extend([200, 0, 100, 0]);
        assert_eq!(read_dimensions(&vp8, ImageFormat::Webp), Some((200, 100)));
    }

    #[test]
    fn truncated_or_malformed_headers_return_none_without_panicking() {
        assert_eq!(
            read_dimensions(&[0xFF, 0xD8, 0xFF], ImageFormat::Jpeg),
            None
        );
        assert_eq!(
            read_dimensions(&[0xFF, 0xD8, 0x00, 0x00, 0x00], ImageFormat::Jpeg),
            None
        );
        assert_eq!(read_dimensions(&[0x89, b'P'], ImageFormat::Png), None);
        assert_eq!(read_dimensions(b"RIFF", ImageFormat::Webp), None);
        let loop_bait = [0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x00, 0xFF, 0xE0, 0x00, 0x00];
        assert_eq!(read_dimensions(&loop_bait, ImageFormat::Jpeg), None);
    }

    #[test]
    fn tiff_and_heif_are_not_inspected() {
        assert_eq!(read_dimensions(b"II*\0", ImageFormat::Tiff), None);
        assert_eq!(
            read_dimensions(b"\0\0\0\x18ftypheic", ImageFormat::Heif),
            None
        );
    }
}
