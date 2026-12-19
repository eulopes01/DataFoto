use extractor_core::errors::ExtractionError;
use serde::Serialize;

/// The only error shape the UI ever sees: a generic code, never paths or system messages.
#[derive(Debug, Serialize)]
pub struct CommandError {
    pub code: &'static str,
}

impl From<ExtractionError> for CommandError {
    fn from(error: ExtractionError) -> Self {
        Self { code: error.code() }
    }
}

impl CommandError {
    pub fn internal() -> Self {
        Self { code: "internal-error" }
    }
}
