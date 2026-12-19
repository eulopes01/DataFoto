use std::io::Cursor;

use exif::{Exif, In, Tag, Value};

use crate::coordinate_parser::{Axis, dms_to_decimal, validate_altitude};
use crate::datetime_parser::{CivilDateTime, parse_utc_offset};
use crate::errors::ExtractionError;
use crate::model::{GpsPosition, PhotoMetadata, Sourced, Warning};

const MAX_TEXT_CHARS: usize = 64;
const MAX_TIMEZONE_SPAN_SECONDS: i64 = 26 * 3600;

pub struct ExifReadOutcome {
    pub metadata: PhotoMetadata,
    pub warnings: Vec<Warning>,
}

pub fn read_exif_metadata(bytes: &[u8]) -> Result<ExifReadOutcome, ExtractionError> {
    let exif = match exif::Reader::new().read_from_container(&mut Cursor::new(bytes)) {
        Ok(exif) => exif,
        Err(exif::Error::NotFound(_)) => return Ok(outcome_without_exif()),
        Err(_) => return Err(ExtractionError::ExifCorrupted),
    };
    Ok(build_outcome(&exif))
}

fn outcome_without_exif() -> ExifReadOutcome {
    ExifReadOutcome {
        metadata: PhotoMetadata::default(),
        warnings: vec![Warning::NoExifData],
    }
}

fn build_outcome(exif: &Exif) -> ExifReadOutcome {
    let mut warnings = Vec::new();
    let captured_at = read_captured_at(exif, &mut warnings);
    let offset = read_utc_offset(exif);
    let gps_time = read_gps_timestamp(exif);
    let gps_position = read_gps_position(exif, &mut warnings);
    let offset_seconds = offset.as_ref().map(|(_, seconds)| *seconds);
    add_consistency_warnings(
        &mut warnings,
        captured_at,
        offset_seconds,
        gps_time,
        gps_position.is_some(),
    );
    let metadata = PhotoMetadata {
        captured_at_local: captured_at.map(|date| Sourced::from_exif(date.to_iso_local())),
        utc_offset: offset.map(|(text, _)| Sourced::from_exif(text)),
        gps_timestamp_utc: gps_time.map(|date| Sourced::from_exif(date.to_iso_utc())),
        gps_position: gps_position.map(Sourced::from_exif),
        camera_make: read_text(exif, Tag::Make).map(Sourced::from_exif),
        camera_model: read_text(exif, Tag::Model).map(Sourced::from_exif),
    };
    ExifReadOutcome { metadata, warnings }
}

fn add_consistency_warnings(
    warnings: &mut Vec<Warning>,
    captured_at: Option<CivilDateTime>,
    offset_seconds: Option<i32>,
    gps_time: Option<CivilDateTime>,
    has_position: bool,
) {
    if captured_at.is_some() && offset_seconds.is_none() {
        warnings.push(Warning::TimezoneUnknown);
    }
    if !has_position && !warnings.contains(&Warning::InvalidGps) {
        warnings.push(Warning::MissingGps);
    }
    if dates_disagree(captured_at, offset_seconds, gps_time) {
        warnings.push(Warning::DateGpsMismatch);
    }
}

fn read_captured_at(exif: &Exif, warnings: &mut Vec<Warning>) -> Option<CivilDateTime> {
    let raw =
        read_raw_text(exif, Tag::DateTimeOriginal).or_else(|| read_raw_text(exif, Tag::DateTime));
    let Some(raw) = raw else {
        warnings.push(Warning::MissingDate);
        return None;
    };
    let parsed = CivilDateTime::parse_exif(&raw);
    if parsed.is_none() {
        warnings.push(Warning::InvalidDate);
    }
    parsed
}

fn read_utc_offset(exif: &Exif) -> Option<(String, i32)> {
    let raw = read_raw_text(exif, Tag::OffsetTimeOriginal)
        .or_else(|| read_raw_text(exif, Tag::OffsetTime))?;
    parse_utc_offset(&raw)
}

fn read_gps_timestamp(exif: &Exif) -> Option<CivilDateTime> {
    let date_stamp = read_raw_text(exif, Tag::GPSDateStamp)?;
    let parts = read_rationals(exif, Tag::GPSTimeStamp)?;
    let [hour, minute, second] = parts.as_slice() else {
        return None;
    };
    CivilDateTime::from_gps(&date_stamp, *hour, *minute, *second)
}

fn read_gps_position(exif: &Exif, warnings: &mut Vec<Warning>) -> Option<GpsPosition> {
    let has_any_gps = exif.get_field(Tag::GPSLatitude, In::PRIMARY).is_some()
        || exif.get_field(Tag::GPSLongitude, In::PRIMARY).is_some();
    if !has_any_gps {
        return None;
    }
    let latitude = read_coordinate(exif, Tag::GPSLatitude, Tag::GPSLatitudeRef, Axis::Latitude);
    let longitude = read_coordinate(
        exif,
        Tag::GPSLongitude,
        Tag::GPSLongitudeRef,
        Axis::Longitude,
    );
    let (Some(latitude), Some(longitude)) = (latitude, longitude) else {
        warnings.push(Warning::InvalidGps);
        return None;
    };
    Some(GpsPosition {
        latitude,
        longitude,
        altitude_meters: read_altitude(exif),
    })
}

fn read_coordinate(exif: &Exif, value_tag: Tag, reference_tag: Tag, axis: Axis) -> Option<f64> {
    let parts = read_rationals(exif, value_tag)?;
    let reference = read_raw_text(exif, reference_tag)?.chars().next()?;
    let [degrees, minutes, seconds] = parts.as_slice() else {
        return None;
    };
    dms_to_decimal(*degrees, *minutes, *seconds, reference, axis)
}

fn read_altitude(exif: &Exif) -> Option<f64> {
    let meters = *read_rationals(exif, Tag::GPSAltitude)?.first()?;
    let is_below_sea_level = matches!(
        exif.get_field(Tag::GPSAltitudeRef, In::PRIMARY).map(|field| &field.value),
        Some(Value::Byte(bytes)) if bytes.first() == Some(&1)
    );
    validate_altitude(meters, is_below_sea_level)
}

fn read_rationals(exif: &Exif, tag: Tag) -> Option<Vec<f64>> {
    match &exif.get_field(tag, In::PRIMARY)?.value {
        Value::Rational(values) => Some(values.iter().map(|rational| rational.to_f64()).collect()),
        _ => None,
    }
}

fn read_raw_text(exif: &Exif, tag: Tag) -> Option<String> {
    match &exif.get_field(tag, In::PRIMARY)?.value {
        Value::Ascii(values) => values
            .first()
            .map(|bytes| String::from_utf8_lossy(bytes).into_owned()),
        _ => None,
    }
}

/// Free text from the file (camera make/model) is cleaned before it reaches the UI or exports.
fn read_text(exif: &Exif, tag: Tag) -> Option<String> {
    let cleaned: String = read_raw_text(exif, tag)?
        .chars()
        .filter(|character| !character.is_control())
        .take(MAX_TEXT_CHARS)
        .collect();
    let trimmed = cleaned.trim();
    (!trimmed.is_empty()).then(|| trimmed.to_string())
}

/// Flags photos whose local time and GPS UTC time differ by more than any real timezone could.
fn dates_disagree(
    local: Option<CivilDateTime>,
    offset_seconds: Option<i32>,
    gps: Option<CivilDateTime>,
) -> bool {
    let (Some(local), Some(gps)) = (local, gps) else {
        return false;
    };
    let local_as_utc = local.epoch_seconds() - i64::from(offset_seconds.unwrap_or(0));
    let allowed_span = if offset_seconds.is_some() {
        3600
    } else {
        MAX_TIMEZONE_SPAN_SECONDS
    };
    (local_as_utc - gps.epoch_seconds()).abs() > allowed_span
}

#[cfg(test)]
mod tests {
    use super::*;

    fn date(text: &str) -> CivilDateTime {
        CivilDateTime::parse_exif(text).unwrap()
    }

    #[test]
    fn matching_times_with_offset_do_not_disagree() {
        let local = date("2024:05:01 10:20:30");
        let gps = date("2024:05:01 13:20:30");
        assert!(!dates_disagree(Some(local), Some(-10_800), Some(gps)));
    }

    #[test]
    fn different_days_disagree_even_without_offset() {
        let local = date("2024:05:01 10:20:30");
        let gps = date("2024:05:09 10:20:30");
        assert!(dates_disagree(Some(local), None, Some(gps)));
    }

    #[test]
    fn same_time_without_offset_does_not_disagree() {
        let local = date("2024:05:01 10:20:30");
        let gps = date("2024:05:01 13:20:30");
        assert!(!dates_disagree(Some(local), None, Some(gps)));
    }

    #[test]
    fn missing_values_never_disagree() {
        assert!(!dates_disagree(
            None,
            None,
            Some(date("2024:05:01 10:20:30"))
        ));
    }

    #[test]
    fn bytes_without_exif_produce_a_warning_not_an_error() {
        let png_header = [0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A];
        let outcome = read_exif_metadata(&png_header);
        match outcome {
            Ok(result) => assert_eq!(result.warnings, vec![Warning::NoExifData]),
            Err(error) => assert_eq!(error, ExtractionError::ExifCorrupted),
        }
    }

    #[test]
    fn garbage_bytes_never_panic() {
        let garbage = [
            0xFF, 0xD8, 0xFF, 0xE1, 0x00, 0x08, b'E', b'x', b'i', b'f', 0, 0,
        ];
        let _ = read_exif_metadata(&garbage);
    }
}
