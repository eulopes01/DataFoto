mod support;

use std::io::Write;

use extractor_core::batch::extract_single;
use extractor_core::model::{ItemResult, Warning};
use support::{Entry, build_jpeg, gps_entries};

fn extract_from_jpeg(bytes: &[u8]) -> ItemResult {
    let mut file = tempfile::Builder::new().suffix(".jpg").tempfile().unwrap();
    file.write_all(bytes).unwrap();
    extract_single(file.path())
}

fn full_gps() -> Vec<Entry> {
    let mut entries = gps_entries(
        [(23, 1), (33, 1), (0, 1)],
        "S",
        [(46, 1), (38, 1), (0, 1)],
        "W",
    );
    entries.push(Entry::byte(0x0005, 0));
    entries.push(Entry::rationals(0x0006, &[(760, 1)]));
    entries.push(Entry::rationals(0x0007, &[(13, 1), (20, 1), (30, 1)]));
    entries.push(Entry::ascii(0x001D, "2024:05:01"));
    entries
}

fn camera_and_date(date: &str) -> (Vec<Entry>, Vec<Entry>) {
    let ifd0 = vec![
        Entry::ascii(0x010F, "TestCam"),
        Entry::ascii(0x0110, "Model X"),
    ];
    let exif = vec![Entry::ascii(0x9003, date), Entry::ascii(0x9011, "-03:00")];
    (ifd0, exif)
}

#[test]
fn extracts_all_fields_from_a_complete_photo() {
    let (ifd0, exif) = camera_and_date("2024:05:01 10:20:30");
    let result = extract_from_jpeg(&build_jpeg(ifd0, exif, full_gps()));
    let metadata = result.metadata.expect("metadata");
    let position = metadata.gps_position.expect("gps").value;
    assert!((position.latitude + 23.55).abs() < 1e-6);
    assert!((position.longitude + 46.633333).abs() < 1e-5);
    assert_eq!(position.altitude_meters, Some(760.0));
    assert_eq!(
        metadata.captured_at_local.unwrap().value,
        "2024-05-01T10:20:30"
    );
    assert_eq!(metadata.utc_offset.unwrap().value, "-03:00");
    assert_eq!(
        metadata.gps_timestamp_utc.unwrap().value,
        "2024-05-01T13:20:30Z"
    );
    assert_eq!(metadata.camera_make.unwrap().value, "TestCam");
    assert!(
        result.warnings.is_empty(),
        "unexpected warnings: {:?}",
        result.warnings
    );
}

#[test]
fn photo_without_gps_warns_but_keeps_the_date() {
    let (ifd0, exif) = camera_and_date("2024:05:01 10:20:30");
    let result = extract_from_jpeg(&build_jpeg(ifd0, exif, vec![]));
    assert!(result.metadata.as_ref().unwrap().gps_position.is_none());
    assert_eq!(result.warnings, vec![Warning::MissingGps]);
}

#[test]
fn zero_denominator_coordinates_are_rejected_not_exposed() {
    let gps = gps_entries(
        [(23, 0), (33, 1), (0, 1)],
        "S",
        [(46, 1), (38, 1), (0, 1)],
        "W",
    );
    let (ifd0, exif) = camera_and_date("2024:05:01 10:20:30");
    let result = extract_from_jpeg(&build_jpeg(ifd0, exif, gps));
    assert!(result.metadata.unwrap().gps_position.is_none());
    assert!(result.warnings.contains(&Warning::InvalidGps));
}

#[test]
fn out_of_range_latitude_is_rejected() {
    let gps = gps_entries(
        [(95, 1), (0, 1), (0, 1)],
        "N",
        [(46, 1), (38, 1), (0, 1)],
        "W",
    );
    let (ifd0, exif) = camera_and_date("2024:05:01 10:20:30");
    let result = extract_from_jpeg(&build_jpeg(ifd0, exif, gps));
    assert!(result.warnings.contains(&Warning::InvalidGps));
}

#[test]
fn placeholder_date_is_flagged_invalid() {
    let (ifd0, exif) = camera_and_date("0000:00:00 00:00:00");
    let result = extract_from_jpeg(&build_jpeg(ifd0, exif, vec![]));
    assert!(result.metadata.unwrap().captured_at_local.is_none());
    assert!(result.warnings.contains(&Warning::InvalidDate));
}

#[test]
fn forged_date_far_from_gps_time_is_flagged() {
    let (ifd0, exif) = camera_and_date("2019:01:01 10:20:30");
    let result = extract_from_jpeg(&build_jpeg(ifd0, exif, full_gps()));
    assert!(result.warnings.contains(&Warning::DateGpsMismatch));
}

#[test]
fn date_without_offset_is_marked_timezone_unknown() {
    let ifd0 = vec![];
    let exif = vec![Entry::ascii(0x9003, "2024:05:01 10:20:30")];
    let result = extract_from_jpeg(&build_jpeg(ifd0, exif, vec![]));
    assert!(result.warnings.contains(&Warning::TimezoneUnknown));
}

#[test]
fn hostile_camera_text_is_cleaned_and_truncated() {
    let hostile = format!("=cmd|'/c calc'!A1\n\u{7}{}", "A".repeat(500));
    let ifd0 = vec![Entry::ascii(0x010F, &hostile)];
    let exif = vec![Entry::ascii(0x9003, "2024:05:01 10:20:30")];
    let result = extract_from_jpeg(&build_jpeg(ifd0, exif, vec![]));
    let make = result.metadata.unwrap().camera_make.unwrap().value;
    assert!(make.chars().count() <= 64);
    assert!(!make.chars().any(char::is_control));
}

#[test]
fn truncated_exif_never_panics() {
    let (ifd0, exif) = camera_and_date("2024:05:01 10:20:30");
    let full = build_jpeg(ifd0, exif, full_gps());
    for cut in (4..full.len()).step_by(7) {
        let _ = extract_from_jpeg(&full[..cut]);
    }
}
