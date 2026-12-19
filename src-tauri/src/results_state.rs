use std::sync::Mutex;

use extractor_core::batch::MAX_BATCH_FILES;
use extractor_core::errors::ExtractionError;
use extractor_core::model::ItemResult;

use crate::command_error::CommandError;

/// Keeps the batch results in Rust, so exports never depend on data sent back by the WebView.
#[derive(Default)]
pub struct ResultsState(Mutex<Vec<ItemResult>>);

impl ResultsState {
    /// Index 0 starts a new batch; any other index must be the next one in order.
    pub fn record(&self, index: usize, result: ItemResult) -> Result<(), CommandError> {
        let mut guard = self.0.lock().map_err(|_| CommandError::internal())?;
        if index == 0 {
            guard.clear();
        }
        if index >= MAX_BATCH_FILES {
            return Err(ExtractionError::BatchTooLarge.into());
        }
        if index != guard.len() {
            return Err(ExtractionError::InvalidRequest.into());
        }
        guard.push(result);
        Ok(())
    }

    pub fn snapshot(&self) -> Result<Vec<ItemResult>, CommandError> {
        let guard = self.0.lock().map_err(|_| CommandError::internal())?;
        Ok(guard.clone())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn item(name: &str) -> ItemResult {
        ItemResult::failure(name.to_string(), ExtractionError::FileEmpty)
    }

    #[test]
    fn index_zero_starts_a_new_batch() {
        let state = ResultsState::default();
        state.record(0, item("a")).unwrap();
        state.record(1, item("b")).unwrap();
        state.record(0, item("c")).unwrap();
        assert_eq!(state.snapshot().unwrap().len(), 1);
    }

    #[test]
    fn out_of_order_or_oversized_indexes_are_rejected() {
        let state = ResultsState::default();
        state.record(0, item("a")).unwrap();
        assert!(state.record(5, item("x")).is_err());
        assert!(state.record(MAX_BATCH_FILES, item("x")).is_err());
        assert_eq!(state.snapshot().unwrap().len(), 1);
    }
}
