use serde::Deserialize;

use crate::errors::ExtractionError;
use crate::model::{ItemResult, PhotoMetadata, Sourced};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ExportFormat {
    Csv,
    Json,
}

impl ExportFormat {
    pub fn extension(self) -> &'static str {
        match self {
            Self::Csv => "csv",
            Self::Json => "json",
        }
    }

    pub fn default_file_name(self) -> &'static str {
        match self {
            Self::Csv => "photo-metadata.csv",
            Self::Json => "photo-metadata.json",
        }
    }
}

pub fn render(format: ExportFormat, results: &[ItemResult]) -> Result<String, ExtractionError> {
    match format {
        ExportFormat::Csv => Ok(to_csv(results)),
        ExportFormat::Json => to_json(results),
    }
}

const CSV_HEADER: [&str; 12] = [
    "file_name",
    "status",
    "error_code",
    "captured_at_local",
    "utc_offset",
    "gps_timestamp_utc",
    "latitude",
    "longitude",
    "altitude_meters",
    "camera_make",
    "camera_model",
    "warnings",
];

pub fn to_json(results: &[ItemResult]) -> Result<String, ExtractionError> {
    serde_json::to_string_pretty(results).map_err(|_| ExtractionError::ExportFailed)
}

pub fn to_csv(results: &[ItemResult]) -> String {
    let mut lines = vec![CSV_HEADER.join(",")];
    lines.extend(results.iter().map(csv_row));
    lines.join("\r\n") + "\r\n"
}

fn csv_row(result: &ItemResult) -> String {
    let empty = PhotoMetadata::default();
    let metadata = result.metadata.as_ref().unwrap_or(&empty);
    let mut cells = leading_text_cells(result, metadata);
    cells.extend(position_cells(metadata));
    cells.extend(trailing_text_cells(result, metadata));
    cells.join(",")
}

/// Only the file name comes from outside. The other cells are fixed words or values this program
/// validated (dates, `±HH:MM` offsets), so a leading `-` such as `-03:00` must stay as it is.
fn leading_text_cells(result: &ItemResult, metadata: &PhotoMetadata) -> Vec<String> {
    let status = if result.error_code.is_some() { "error" } else { "ok" };
    let validated = [
        status.to_string(),
        result.error_code.unwrap_or("").to_string(),
        text_value(&metadata.captured_at_local),
        text_value(&metadata.utc_offset),
        text_value(&metadata.gps_timestamp_utc),
    ];
    let mut cells = vec![escape_csv_cell(&result.file_name)];
    cells.extend(validated.iter().map(|cell| quote_if_needed(cell)));
    cells
}

/// Numbers are formatted here, so they skip formula neutralization (a negative number starts with `-`).
fn position_cells(metadata: &PhotoMetadata) -> Vec<String> {
    let position = metadata.gps_position.as_ref().map(|sourced| &sourced.value);
    vec![
        position
            .map(|gps| format!("{:.6}", gps.latitude))
            .unwrap_or_default(),
        position
            .map(|gps| format!("{:.6}", gps.longitude))
            .unwrap_or_default(),
        position
            .and_then(|gps| gps.altitude_meters)
            .map(|meters| format!("{meters:.1}"))
            .unwrap_or_default(),
    ]
}

fn trailing_text_cells(result: &ItemResult, metadata: &PhotoMetadata) -> Vec<String> {
    [
        text_value(&metadata.camera_make),
        text_value(&metadata.camera_model),
        warnings_text(result),
    ]
    .iter()
    .map(|cell| escape_csv_cell(cell))
    .collect()
}

fn text_value(field: &Option<Sourced<String>>) -> String {
    field
        .as_ref()
        .map(|sourced| sourced.value.clone())
        .unwrap_or_default()
}

fn warnings_text(result: &ItemResult) -> String {
    let names: Vec<String> = result
        .warnings
        .iter()
        .filter_map(|warning| serde_json::to_value(warning).ok())
        .filter_map(|value| value.as_str().map(str::to_string))
        .collect();
    names.join(";")
}

/// For text that came from the file: neutralizes formula injection, then applies RFC 4180 quoting.
/// Numbers formatted by this program must not go through here (a negative number starts with `-`).
fn escape_csv_cell(cell: &str) -> String {
    let neutralized = if starts_like_formula(cell) {
        format!("'{cell}")
    } else {
        cell.to_string()
    };
    quote_if_needed(&neutralized)
}

fn quote_if_needed(cell: &str) -> String {
    if cell.contains(['"', ',', '\n', '\r']) {
        format!("\"{}\"", cell.replace('"', "\"\""))
    } else {
        cell.to_string()
    }
}

fn starts_like_formula(cell: &str) -> bool {
    matches!(
        cell.chars().next(),
        Some('=' | '+' | '-' | '@' | '\t' | '\r')
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::{GpsPosition, Warning};

    fn sample_result() -> ItemResult {
        ItemResult {
            file_name: "photo.jpg".to_string(),
            error_code: None,
            metadata: Some(PhotoMetadata {
                captured_at_local: Some(Sourced::from_exif("2024-05-01T10:20:30".to_string())),
                gps_position: Some(Sourced::from_exif(GpsPosition {
                    latitude: -23.55,
                    longitude: -46.633333,
                    altitude_meters: Some(760.0),
                })),
                ..PhotoMetadata::default()
            }),
            warnings: vec![Warning::TimezoneUnknown],
        }
    }

    #[test]
    fn render_dispatches_by_format_and_parses_lowercase_names() {
        let format: ExportFormat = serde_json::from_str("\"csv\"").unwrap();
        assert_eq!(format, ExportFormat::Csv);
        assert!(serde_json::from_str::<ExportFormat>("\"xml\"").is_err());
        assert!(
            render(ExportFormat::Csv, &[])
                .unwrap()
                .starts_with("file_name,")
        );
        assert_eq!(render(ExportFormat::Json, &[]).unwrap(), "[]");
    }

    #[test]
    fn csv_has_header_and_one_row_per_result() {
        let csv = to_csv(&[sample_result()]);
        let lines: Vec<&str> = csv.trim_end().split("\r\n").collect();
        assert_eq!(lines.len(), 2);
        assert!(
            lines[1].starts_with("photo.jpg,ok,,2024-05-01T10:20:30,,,-23.550000,-46.633333,760.0")
        );
        assert!(lines[1].ends_with("timezone-unknown"));
    }

    #[test]
    fn csv_keeps_a_negative_utc_offset_unchanged() {
        let mut result = sample_result();
        result.metadata.as_mut().unwrap().utc_offset = Some(Sourced::from_exif("-03:00".to_string()));
        let csv = to_csv(&[result]);
        assert!(csv.contains(",2024-05-01T10:20:30,-03:00,"), "{csv}");
        assert!(!csv.contains("'-03:00"));
    }

    #[test]
    fn csv_neutralizes_formula_injection_in_camera_text() {
        let mut result = sample_result();
        result.metadata.as_mut().unwrap().camera_make = Some(Sourced::from_exif("=cmd|' /c calc'!A1".to_string()));
        assert!(to_csv(&[result]).contains(",'=cmd|"));
    }

    #[test]
    fn csv_neutralizes_formula_injection_in_file_names() {
        let mut result = sample_result();
        result.file_name = "=HYPERLINK(\"http://evil\")".to_string();
        let csv = to_csv(&[result]);
        assert!(csv.contains("\"'=HYPERLINK(\"\"http://evil\"\")\""));
    }

    #[test]
    fn csv_quotes_cells_with_commas_and_quotes() {
        assert_eq!(escape_csv_cell("a,b"), "\"a,b\"");
        assert_eq!(escape_csv_cell("say \"hi\""), "\"say \"\"hi\"\"\"");
        assert_eq!(escape_csv_cell("plain"), "plain");
    }

    #[test]
    fn failed_items_are_exported_with_error_code() {
        let failed = ItemResult::failure("bad.jpg".to_string(), ExtractionError::UnsupportedFormat);
        let csv = to_csv(&[failed]);
        assert!(csv.contains("bad.jpg,error,unsupported-format"));
    }

    #[test]
    fn json_uses_camel_case_and_kebab_case_sources() {
        let json = to_json(&[sample_result()]).unwrap();
        assert!(json.contains("\"capturedAtLocal\""));
        assert!(json.contains("\"source\": \"exif\""));
        assert!(json.contains("\"timezone-unknown\""));
    }
}
