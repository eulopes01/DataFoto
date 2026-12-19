use std::path::PathBuf;
use std::sync::Mutex;

use extractor_core::errors::ExtractionError;

use crate::command_error::CommandError;

/// What the user chose for a Quick Stamp run. Only Rust knows these paths; the WebView refers to photos by number.
#[derive(Clone)]
pub struct QuickJob {
    pub source_root: PathBuf,
    pub photos: Vec<PathBuf>,
    pub output_root: Option<PathBuf>,
}

#[derive(Default)]
pub struct QuickJobState(Mutex<Option<QuickJob>>);

impl QuickJobState {
    pub fn start(&self, source_root: PathBuf, photos: Vec<PathBuf>) -> Result<(), CommandError> {
        *self.0.lock().map_err(|_| CommandError::internal())? = Some(QuickJob { source_root, photos, output_root: None });
        Ok(())
    }

    pub fn set_output(&self, folder: PathBuf) -> Result<(), CommandError> {
        let mut guard = self.0.lock().map_err(|_| CommandError::internal())?;
        guard.as_mut().ok_or(ExtractionError::NoQuickJob)?.output_root = Some(folder);
        Ok(())
    }

    pub fn snapshot(&self) -> Result<QuickJob, CommandError> {
        let guard = self.0.lock().map_err(|_| CommandError::internal())?;
        Ok(guard.clone().ok_or(ExtractionError::NoQuickJob)?)
    }
}

impl QuickJob {
    pub fn photo(&self, index: usize) -> Result<&PathBuf, CommandError> {
        Ok(self.photos.get(index).ok_or(ExtractionError::InvalidRequest)?)
    }

    pub fn output(&self) -> Result<&PathBuf, CommandError> {
        Ok(self.output_root.as_ref().ok_or(ExtractionError::NoOutputFolder)?)
    }
}
