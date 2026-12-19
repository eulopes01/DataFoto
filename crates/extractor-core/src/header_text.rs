const MAX_ENCODED_CHARS: usize = 1024;

/// Decodes `encodeURIComponent` text sent in a header. Returns `None` for anything malformed.
pub fn percent_decode(encoded: &str) -> Option<String> {
    if encoded.len() > MAX_ENCODED_CHARS {
        return None;
    }
    let bytes = encoded.as_bytes();
    let mut decoded = Vec::with_capacity(bytes.len());
    let mut index = 0;
    while index < bytes.len() {
        if bytes[index] == b'%' {
            decoded.push(hex_pair(bytes.get(index + 1..index + 3)?)?);
            index += 3;
        } else {
            decoded.push(bytes[index]);
            index += 1;
        }
    }
    String::from_utf8(decoded).ok()
}

fn hex_pair(pair: &[u8]) -> Option<u8> {
    let high = char::from(*pair.first()?).to_digit(16)?;
    let low = char::from(*pair.get(1)?).to_digit(16)?;
    u8::try_from(high * 16 + low).ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decodes_utf8_names() {
        assert_eq!(
            percent_decode("S%C3%A3o%20Paulo.jpg").as_deref(),
            Some("São Paulo.jpg")
        );
        assert_eq!(percent_decode("plain.jpg").as_deref(), Some("plain.jpg"));
    }

    #[test]
    fn rejects_malformed_sequences() {
        assert!(percent_decode("bad%").is_none());
        assert!(percent_decode("bad%G1").is_none());
        assert!(percent_decode("bad%C3").is_none());
        assert!(percent_decode(&"a".repeat(MAX_ENCODED_CHARS + 1)).is_none());
    }
}
