//! The JSON produced here is validated by the TypeScript schema (tests/contract.test.ts).
//! Regenerate with: UPDATE_CONTRACT=1 cargo test -p extractor-core --test contract

mod support;

use std::io::Write;

use extractor_core::batch::extract_single;
use extractor_core::model::ItemResult;
use support::{Entry, build_jpeg, gps_entries};

const CONTRACT_PATH: &str = concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../contracts/item-results.json"
);

fn extract_named(bytes: &[u8], suffix: &str) -> ItemResult {
    let mut file = tempfile::Builder::new()
        .prefix("contract-")
        .suffix(suffix)
        .tempfile()
        .unwrap();
    file.write_all(bytes).unwrap();
    let mut result = extract_single(file.path());
    result.file_name = format!("sample{suffix}");
    result
}

fn sample_results() -> Vec<ItemResult> {
    let mut gps = gps_entries(
        [(23, 1), (33, 1), (0, 1)],
        "S",
        [(46, 1), (38, 1), (0, 1)],
        "W",
    );
    gps.push(Entry::rationals(0x0006, &[(760, 1)]));
    let exif = vec![
        Entry::ascii(0x9003, "2024:05:01 10:20:30"),
        Entry::ascii(0x9011, "-03:00"),
    ];
    let complete = build_jpeg(vec![Entry::ascii(0x010F, "TestCam")], exif, gps);
    let without_exif = [0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A];
    vec![
        extract_named(&complete, ".jpg"),
        extract_named(&without_exif, ".png"),
        extract_named(b"not an image", ".txt"),
    ]
}

#[test]
fn serialized_results_match_the_shared_contract_fixture() {
    let actual = serde_json::to_value(sample_results()).unwrap();
    if std::env::var("UPDATE_CONTRACT").is_ok() {
        std::fs::write(
            CONTRACT_PATH,
            serde_json::to_string_pretty(&actual).unwrap() + "\n",
        )
        .unwrap();
    }
    let expected: serde_json::Value =
        serde_json::from_str(&std::fs::read_to_string(CONTRACT_PATH).unwrap()).unwrap();
    assert_eq!(actual, expected);
}
