use serde::Serialize;

/// Where a value came from. `Ocr` is reserved for stage 2.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum FieldSource {
    Exif,
    Ocr,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Sourced<T> {
    pub value: T,
    pub source: FieldSource,
}

impl<T> Sourced<T> {
    pub fn from_exif(value: T) -> Self {
        Self {
            value,
            source: FieldSource::Exif,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum Warning {
    NoExifData,
    MissingDate,
    MissingGps,
    TimezoneUnknown,
    InvalidGps,
    InvalidDate,
    DateGpsMismatch,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GpsPosition {
    pub latitude: f64,
    pub longitude: f64,
    pub altitude_meters: Option<f64>,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PhotoMetadata {
    /// Local capture time as `YYYY-MM-DDTHH:MM:SS`, without timezone.
    pub captured_at_local: Option<Sourced<String>>,
    /// Offset such as `-03:00`, only when the camera recorded it.
    pub utc_offset: Option<Sourced<String>>,
    /// GPS timestamp (always UTC) as `YYYY-MM-DDTHH:MM:SSZ`.
    pub gps_timestamp_utc: Option<Sourced<String>>,
    pub gps_position: Option<Sourced<GpsPosition>>,
    pub camera_make: Option<Sourced<String>>,
    pub camera_model: Option<Sourced<String>>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ItemResult {
    pub file_name: String,
    pub error_code: Option<&'static str>,
    pub metadata: Option<PhotoMetadata>,
    pub warnings: Vec<Warning>,
}

impl ItemResult {
    pub fn failure(file_name: String, error: crate::errors::ExtractionError) -> Self {
        Self {
            file_name,
            error_code: Some(error.code()),
            metadata: None,
            warnings: Vec::new(),
        }
    }
}
