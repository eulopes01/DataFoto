use std::path::PathBuf;
use std::sync::Mutex;

use extractor_core::errors::ExtractionError;

use crate::command_error::CommandError;

/// The folder chosen in the native dialog for a batch. Only Rust knows this path.
#[derive(Default)]
pub struct OutputFolderState(Mutex<Option<PathBuf>>);

impl OutputFolderState {
    pub fn set(&self, folder: PathBuf) -> Result<(), CommandError> {
        let mut guard = self.0.lock().map_err(|_| CommandError::internal())?;
        *guard = Some(folder);
        Ok(())
    }

    pub fn get(&self) -> Result<PathBuf, CommandError> {
        let guard = self.0.lock().map_err(|_| CommandError::internal())?;
        guard.clone().ok_or_else(|| ExtractionError::NoOutputFolder.into())
    }
}
