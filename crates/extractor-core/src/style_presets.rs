use serde::{Deserialize, Serialize};

use crate::errors::ExtractionError;

pub const MAX_PRESETS: usize = 50;
pub const MAX_NAME_CHARS: usize = 40;
pub const MAX_LOCATION_CHARS: usize = 64;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum DateFormat {
    #[serde(rename = "dmy")]
    DayMonthYear,
    #[serde(rename = "dmmmy")]
    DayMonthNameYear,
    #[serde(rename = "ymd")]
    YearMonthDay,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum TimeFormat {
    #[serde(rename = "24h")]
    Hours24,
    #[serde(rename = "24hs")]
    Hours24Seconds,
    #[serde(rename = "12h")]
    Hours12,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum CoordFormat {
    #[serde(rename = "dec")]
    Decimal,
    #[serde(rename = "dms")]
    DegreesMinutesSeconds,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum Position {
    #[serde(rename = "tl")]
    TopLeft,
    #[serde(rename = "tr")]
    TopRight,
    #[serde(rename = "bl")]
    BottomLeft,
    #[serde(rename = "br")]
    BottomRight,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum TextAlign {
    Auto,
    Left,
    Center,
    Right,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Background {
    Shadow,
    Band,
    Card,
    Camera,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Font {
    Sans,
    Mono,
    Classic,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum OutputMime {
    #[serde(rename = "image/jpeg")]
    Jpeg,
    #[serde(rename = "image/png")]
    Png,
}

/// The look of a stamp. Date, time and GPS are not here: they always come from each photo.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PresetStyle {
    pub show_date: bool,
    pub show_weekday: bool,
    pub show_time: bool,
    pub show_coords: bool,
    pub show_location: bool,
    pub date_format: DateFormat,
    pub time_format: TimeFormat,
    pub coord_format: CoordFormat,
    pub location: String,
    pub position: Position,
    pub align: TextAlign,
    pub bg_style: Background,
    pub font: Font,
    pub color: String,
    pub font_size: f64,
    pub margin: f64,
    pub opacity: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PresetExport {
    pub mime: OutputMime,
    pub jpeg_quality: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct StylePreset {
    pub name: String,
    pub style: PresetStyle,
    pub export: PresetExport,
}

fn is_hex_color(value: &str) -> bool {
    value.len() == 7 && value.starts_with('#') && value[1..].chars().all(|character| character.is_ascii_hexdigit())
}

fn is_plain_text(value: &str, max_chars: usize) -> bool {
    value.chars().count() <= max_chars && !value.chars().any(char::is_control)
}

fn in_range(value: f64, min: f64, max: f64) -> bool {
    value.is_finite() && (min..=max).contains(&value)
}

fn has_valid_name(preset: &StylePreset) -> bool {
    let name = preset.name.trim();
    !name.is_empty() && name == preset.name && is_plain_text(name, MAX_NAME_CHARS)
}

fn has_valid_style(style: &PresetStyle) -> bool {
    is_hex_color(&style.color)
        && is_plain_text(&style.location, MAX_LOCATION_CHARS)
        && in_range(style.font_size, 60.0, 170.0)
        && in_range(style.margin, 1.0, 10.0)
        && in_range(style.opacity, 35.0, 100.0)
}

/// The same limits the sliders and the TypeScript schema use.
pub fn validate_preset(preset: &StylePreset) -> Result<(), ExtractionError> {
    let is_valid = has_valid_name(preset) && has_valid_style(&preset.style) && in_range(preset.export.jpeg_quality, 60.0, 100.0);
    if is_valid { Ok(()) } else { Err(ExtractionError::InvalidPreset) }
}

fn same_name(left: &str, right: &str) -> bool {
    left.to_lowercase() == right.to_lowercase()
}

/// Adds the preset, or replaces the one with the same name (ignoring letter case).
pub fn upsert_preset(presets: &mut Vec<StylePreset>, preset: StylePreset) -> Result<(), ExtractionError> {
    validate_preset(&preset)?;
    if let Some(existing) = presets.iter_mut().find(|candidate| same_name(&candidate.name, &preset.name)) {
        *existing = preset;
        return Ok(());
    }
    if presets.len() >= MAX_PRESETS {
        return Err(ExtractionError::TooManyPresets);
    }
    presets.push(preset);
    Ok(())
}

pub fn remove_preset(presets: &mut Vec<StylePreset>, name: &str) {
    presets.retain(|candidate| !same_name(&candidate.name, name));
}

#[cfg(test)]
pub mod tests_support {
    use super::*;

    pub fn sample(name: &str) -> StylePreset {
        StylePreset {
            name: name.to_string(),
            style: PresetStyle {
                show_date: true,
                show_weekday: true,
                show_time: true,
                show_coords: true,
                show_location: true,
                date_format: DateFormat::DayMonthYear,
                time_format: TimeFormat::Hours24,
                coord_format: CoordFormat::Decimal,
                location: "Obra Centro".to_string(),
                position: Position::BottomLeft,
                align: TextAlign::Auto,
                bg_style: Background::Shadow,
                font: Font::Sans,
                color: "#F8FAFC".to_string(),
                font_size: 100.0,
                margin: 3.5,
                opacity: 92.0,
            },
            export: PresetExport { mime: OutputMime::Jpeg, jpeg_quality: 92.0 },
        }
    }
}

#[cfg(test)]
mod tests {
    use super::tests_support::sample;
    use super::*;

    #[test]
    fn a_normal_preset_is_valid() {
        assert!(validate_preset(&sample("Obra")).is_ok());
    }

    #[test]
    fn bad_names_are_rejected() {
        for name in ["", "  ", " padded", "line\nbreak", &"x".repeat(41)] {
            assert_eq!(validate_preset(&sample(name)), Err(ExtractionError::InvalidPreset), "{name:?}");
        }
    }

    #[test]
    fn out_of_range_or_malformed_values_are_rejected() {
        let mut preset = sample("a");
        preset.style.font_size = 500.0;
        assert!(validate_preset(&preset).is_err());
        let mut preset = sample("a");
        preset.style.opacity = f64::NAN;
        assert!(validate_preset(&preset).is_err());
        let mut preset = sample("a");
        preset.style.color = "red".to_string();
        assert!(validate_preset(&preset).is_err());
        let mut preset = sample("a");
        preset.style.location = "x".repeat(65);
        assert!(validate_preset(&preset).is_err());
        let mut preset = sample("a");
        preset.export.jpeg_quality = 10.0;
        assert!(validate_preset(&preset).is_err());
    }

    #[test]
    fn unknown_fields_and_unknown_values_do_not_parse() {
        let mut value = serde_json::to_value(sample("a")).unwrap();
        value["style"]["extra"] = serde_json::json!(1);
        assert!(serde_json::from_value::<StylePreset>(value).is_err());
        let mut value = serde_json::to_value(sample("a")).unwrap();
        value["style"]["font"] = serde_json::json!("comic");
        assert!(serde_json::from_value::<StylePreset>(value).is_err());
    }

    #[test]
    fn json_uses_the_names_the_ui_uses() {
        let value = serde_json::to_value(sample("a")).unwrap();
        assert_eq!(value["style"]["dateFormat"], "dmy");
        assert_eq!(value["style"]["timeFormat"], "24h");
        assert_eq!(value["style"]["position"], "bl");
        assert_eq!(value["export"]["mime"], "image/jpeg");
        assert_eq!(value["export"]["jpegQuality"], 92.0);
    }

    #[test]
    fn saving_the_same_name_replaces_it_ignoring_case() {
        let mut presets = Vec::new();
        upsert_preset(&mut presets, sample("Obra")).unwrap();
        let mut changed = sample("OBRA");
        changed.style.margin = 5.0;
        upsert_preset(&mut presets, changed).unwrap();
        assert_eq!(presets.len(), 1);
        assert_eq!(presets[0].style.margin, 5.0);
    }

    #[test]
    fn the_list_has_a_limit() {
        let mut presets = Vec::new();
        for number in 0..MAX_PRESETS {
            upsert_preset(&mut presets, sample(&format!("estilo {number}"))).unwrap();
        }
        assert_eq!(upsert_preset(&mut presets, sample("one more")), Err(ExtractionError::TooManyPresets));
        assert!(upsert_preset(&mut presets, sample("ESTILO 3")).is_ok());
    }

    #[test]
    fn removing_ignores_case_and_missing_names() {
        let mut presets = vec![sample("Obra")];
        remove_preset(&mut presets, "missing");
        assert_eq!(presets.len(), 1);
        remove_preset(&mut presets, "obra");
        assert!(presets.is_empty());
    }
}
