#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Axis {
    Latitude,
    Longitude,
}

impl Axis {
    fn max_degrees(self) -> f64 {
        match self {
            Axis::Latitude => 90.0,
            Axis::Longitude => 180.0,
        }
    }

    fn sign_for(self, reference: char) -> Option<f64> {
        match (self, reference.to_ascii_uppercase()) {
            (Axis::Latitude, 'N') | (Axis::Longitude, 'E') => Some(1.0),
            (Axis::Latitude, 'S') | (Axis::Longitude, 'W') => Some(-1.0),
            _ => None,
        }
    }
}

/// Converts EXIF degrees/minutes/seconds plus a hemisphere reference to signed decimal degrees.
/// Returns `None` for any non-finite, out-of-range or inconsistent input.
pub fn dms_to_decimal(
    degrees: f64,
    minutes: f64,
    seconds: f64,
    reference: char,
    axis: Axis,
) -> Option<f64> {
    let sign = axis.sign_for(reference)?;
    if !is_valid_dms(degrees, minutes, seconds) {
        return None;
    }
    let decimal = degrees + minutes / 60.0 + seconds / 3600.0;
    if decimal > axis.max_degrees() {
        return None;
    }
    Some(sign * decimal)
}

fn is_valid_dms(degrees: f64, minutes: f64, seconds: f64) -> bool {
    let all_finite = degrees.is_finite() && minutes.is_finite() && seconds.is_finite();
    all_finite && degrees >= 0.0 && (0.0..60.0).contains(&minutes) && (0.0..60.0).contains(&seconds)
}

const MAX_ABS_ALTITUDE_METERS: f64 = 100_000.0;

pub fn validate_altitude(meters: f64, is_below_sea_level: bool) -> Option<f64> {
    if !meters.is_finite() || !(0.0..=MAX_ABS_ALTITUDE_METERS).contains(&meters) {
        return None;
    }
    Some(if is_below_sea_level { -meters } else { meters })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn approx(left: f64, right: f64) -> bool {
        (left - right).abs() < 1e-6
    }

    #[test]
    fn converts_southern_and_western_hemispheres_to_negative() {
        let latitude = dms_to_decimal(23.0, 33.0, 0.0, 'S', Axis::Latitude).unwrap();
        let longitude = dms_to_decimal(46.0, 38.0, 0.0, 'W', Axis::Longitude).unwrap();
        assert!(approx(latitude, -23.55));
        assert!(approx(longitude, -46.633333));
    }

    #[test]
    fn converts_northern_and_eastern_hemispheres_to_positive() {
        let latitude = dms_to_decimal(48.0, 51.0, 30.0, 'N', Axis::Latitude).unwrap();
        assert!(approx(latitude, 48.858333));
    }

    #[test]
    fn rejects_reference_that_does_not_match_axis() {
        assert!(dms_to_decimal(10.0, 0.0, 0.0, 'E', Axis::Latitude).is_none());
        assert!(dms_to_decimal(10.0, 0.0, 0.0, 'X', Axis::Longitude).is_none());
    }

    #[test]
    fn rejects_out_of_range_values() {
        assert!(dms_to_decimal(91.0, 0.0, 0.0, 'N', Axis::Latitude).is_none());
        assert!(dms_to_decimal(181.0, 0.0, 0.0, 'E', Axis::Longitude).is_none());
        assert!(dms_to_decimal(10.0, 60.0, 0.0, 'N', Axis::Latitude).is_none());
        assert!(dms_to_decimal(90.0, 0.0, 1.0, 'N', Axis::Latitude).is_none());
    }

    #[test]
    fn rejects_non_finite_values_from_zero_denominators() {
        assert!(dms_to_decimal(f64::NAN, 0.0, 0.0, 'N', Axis::Latitude).is_none());
        assert!(dms_to_decimal(f64::INFINITY, 0.0, 0.0, 'N', Axis::Latitude).is_none());
    }

    #[test]
    fn applies_altitude_reference() {
        assert_eq!(validate_altitude(760.0, false), Some(760.0));
        assert_eq!(validate_altitude(12.0, true), Some(-12.0));
        assert_eq!(validate_altitude(f64::NAN, false), None);
        assert_eq!(validate_altitude(1e9, false), None);
    }
}
