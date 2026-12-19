const MIN_YEAR: i32 = 1900;
const MAX_YEAR: i32 = 2100;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct CivilDateTime {
    year: i32,
    month: u32,
    day: u32,
    hour: u32,
    minute: u32,
    second: u32,
}

impl CivilDateTime {
    pub fn new(
        year: i32,
        month: u32,
        day: u32,
        hour: u32,
        minute: u32,
        second: u32,
    ) -> Option<Self> {
        let is_valid = (MIN_YEAR..=MAX_YEAR).contains(&year)
            && (1..=12).contains(&month)
            && day >= 1
            && day <= days_in_month(year, month)
            && hour < 24
            && minute < 60
            && second < 60;
        is_valid.then_some(Self {
            year,
            month,
            day,
            hour,
            minute,
            second,
        })
    }

    /// Parses the EXIF format `YYYY:MM:DD HH:MM:SS`.
    pub fn parse_exif(text: &str) -> Option<Self> {
        let text = text.trim_matches(|c: char| c == '\0' || c.is_whitespace());
        let (date_part, time_part) = text.split_once(' ')?;
        let (year, month, day) = parse_date_stamp(date_part)?;
        let mut time_fields = time_part.split(':');
        let hour = parse_digits(time_fields.next()?, 2)?;
        let minute = parse_digits(time_fields.next()?, 2)?;
        let second = parse_digits(time_fields.next()?, 2)?;
        if time_fields.next().is_some() {
            return None;
        }
        Self::new(year, month, day, hour, minute, second)
    }

    /// Builds a UTC timestamp from the EXIF `GPSDateStamp` text and the three `GPSTimeStamp` values.
    pub fn from_gps(date_stamp: &str, hour: f64, minute: f64, second: f64) -> Option<Self> {
        let (year, month, day) =
            parse_date_stamp(date_stamp.trim_matches(|c: char| c == '\0' || c.is_whitespace()))?;
        let [hour, minute, second] = [hour, minute, second].map(whole_seconds_part);
        Self::new(year, month, day, hour?, minute?, second?)
    }

    pub fn to_iso_local(self) -> String {
        format!(
            "{:04}-{:02}-{:02}T{:02}:{:02}:{:02}",
            self.year, self.month, self.day, self.hour, self.minute, self.second
        )
    }

    pub fn to_iso_utc(self) -> String {
        format!("{}Z", self.to_iso_local())
    }

    /// Seconds since 1970-01-01, treating the value as if it were UTC.
    pub fn epoch_seconds(self) -> i64 {
        let days = days_from_civil(self.year, self.month, self.day);
        days * 86_400 + i64::from(self.hour * 3600 + self.minute * 60 + self.second)
    }
}

fn whole_seconds_part(value: f64) -> Option<u32> {
    (value.is_finite() && (0.0..60.0).contains(&value)).then_some(value as u32)
}

fn parse_date_stamp(text: &str) -> Option<(i32, u32, u32)> {
    let mut fields = text.split(':');
    let year = parse_digits(fields.next()?, 4)?;
    let month = parse_digits(fields.next()?, 2)?;
    let day = parse_digits(fields.next()?, 2)?;
    if fields.next().is_some() {
        return None;
    }
    Some((year as i32, month, day))
}

fn parse_digits(text: &str, expected_length: usize) -> Option<u32> {
    let is_valid = text.len() == expected_length && text.bytes().all(|byte| byte.is_ascii_digit());
    if !is_valid {
        return None;
    }
    text.parse().ok()
}

fn is_leap_year(year: i32) -> bool {
    (year % 4 == 0 && year % 100 != 0) || year % 400 == 0
}

fn days_in_month(year: i32, month: u32) -> u32 {
    match month {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        _ if is_leap_year(year) => 29,
        _ => 28,
    }
}

/// Days since 1970-01-01 (Howard Hinnant's civil-from-days algorithm).
fn days_from_civil(year: i32, month: u32, day: u32) -> i64 {
    let year = i64::from(if month <= 2 { year - 1 } else { year });
    let era = year.div_euclid(400);
    let year_of_era = year - era * 400;
    let month_index = i64::from((month + 9) % 12);
    let day_of_year = (153 * month_index + 2) / 5 + i64::from(day) - 1;
    let day_of_era = year_of_era * 365 + year_of_era / 4 - year_of_era / 100 + day_of_year;
    era * 146_097 + day_of_era - 719_468
}

/// Parses an EXIF `OffsetTime*` value such as `+02:00` or `-03:00`.
/// Returns the normalized text and the offset in seconds.
pub fn parse_utc_offset(text: &str) -> Option<(String, i32)> {
    let text = text.trim_matches(|c: char| c == '\0' || c.is_whitespace());
    let sign = match text.chars().next()? {
        '+' => 1,
        '-' => -1,
        _ => return None,
    };
    let (hours_text, minutes_text) = text[1..].split_once(':')?;
    let hours = parse_digits(hours_text, 2)?;
    let minutes = parse_digits(minutes_text, 2)?;
    if hours > 14 || minutes > 59 {
        return None;
    }
    let seconds = sign * (hours * 3600 + minutes * 60) as i32;
    Some((
        format!(
            "{}{:02}:{:02}",
            if sign < 0 { '-' } else { '+' },
            hours,
            minutes
        ),
        seconds,
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_valid_exif_datetime() {
        let parsed = CivilDateTime::parse_exif("2024:05:01 10:20:30").unwrap();
        assert_eq!(parsed.to_iso_local(), "2024-05-01T10:20:30");
    }

    #[test]
    fn tolerates_trailing_nul_bytes() {
        assert!(CivilDateTime::parse_exif("2024:05:01 10:20:30\0").is_some());
    }

    #[test]
    fn rejects_placeholder_and_malformed_dates() {
        for text in [
            "0000:00:00 00:00:00",
            "2024:13:01 10:00:00",
            "2023:02:29 10:00:00",
            "2024-05-01 10:00:00",
            "2024:05:01 25:00:00",
            "2024:05:01",
            "",
            "2024:05:01 10:00:00 extra",
        ] {
            assert!(
                CivilDateTime::parse_exif(text).is_none(),
                "should reject {text:?}"
            );
        }
    }

    #[test]
    fn accepts_leap_day() {
        assert!(CivilDateTime::parse_exif("2024:02:29 00:00:00").is_some());
    }

    #[test]
    fn builds_gps_utc_timestamp() {
        let parsed = CivilDateTime::from_gps("2024:05:01", 13.0, 20.0, 30.9).unwrap();
        assert_eq!(parsed.to_iso_utc(), "2024-05-01T13:20:30Z");
    }

    #[test]
    fn rejects_invalid_gps_time_fields() {
        assert!(CivilDateTime::from_gps("2024:05:01", 24.0, 0.0, 0.0).is_none());
        assert!(CivilDateTime::from_gps("2024:05:01", f64::NAN, 0.0, 0.0).is_none());
    }

    #[test]
    fn computes_epoch_seconds() {
        let epoch = CivilDateTime::new(1970, 1, 1, 0, 0, 0).unwrap();
        assert_eq!(epoch.epoch_seconds(), 0);
        let known = CivilDateTime::new(2024, 5, 1, 0, 0, 0).unwrap();
        assert_eq!(known.epoch_seconds(), 1_714_521_600);
    }

    #[test]
    fn parses_utc_offsets() {
        assert_eq!(
            parse_utc_offset("-03:00"),
            Some(("-03:00".to_string(), -10_800))
        );
        assert_eq!(
            parse_utc_offset("+05:30"),
            Some(("+05:30".to_string(), 19_800))
        );
        assert!(parse_utc_offset("03:00").is_none());
        assert!(parse_utc_offset("+25:00").is_none());
        assert!(parse_utc_offset("+02:75").is_none());
    }
}
