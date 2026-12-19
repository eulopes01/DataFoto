use std::sync::Mutex;

use extractor_core::model::ItemResult;

use crate::command_error::CommandError;

/// Keeps the last extraction in Rust, so exports never depend on data sent back by the WebView.
#[derive(Default)]
pub struct ResultsState(Mutex<Vec<ItemResult>>);

impl ResultsState {
    pub fn replace(&self, results: Vec<ItemResult>) -> Result<(), CommandError> {
        let mut guard = self.0.lock().map_err(|_| CommandError::internal())?;
        *guard = results;
        Ok(())
    }

    pub fn snapshot(&self) -> Result<Vec<ItemResult>, CommandError> {
        let guard = self.0.lock().map_err(|_| CommandError::internal())?;
        Ok(guard.clone())
    }
}
