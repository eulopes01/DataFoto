use std::fmt;

/// Generic, non-leaking error codes. They never contain paths or file content.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ExtractionError {
    FileUnreadable,
    FileTooLarge,
    FileEmpty,
    UnsupportedFormat,
    ExifCorrupted,
    ExportFailed,
    BatchTooLarge,
    NoOutputFolder,
    InvalidRequest,
    ImageTooLarge,
    ImageDecodeFailed,
    InvalidStampData,
    InvalidPreset,
    TooManyPresets,
    NoQuickJob,
    NoImagesFound,
    FolderTooLarge,
}

impl ExtractionError {
    pub fn code(self) -> &'static str {
        match self {
            Self::FileUnreadable => "file-unreadable",
            Self::FileTooLarge => "file-too-large",
            Self::FileEmpty => "file-empty",
            Self::UnsupportedFormat => "unsupported-format",
            Self::ExifCorrupted => "exif-corrupted",
            Self::ExportFailed => "export-failed",
            Self::BatchTooLarge => "batch-too-large",
            Self::NoOutputFolder => "no-output-folder",
            Self::InvalidRequest => "invalid-request",
            Self::ImageTooLarge => "image-too-large",
            Self::ImageDecodeFailed => "image-decode-failed",
            Self::InvalidStampData => "invalid-stamp-data",
            Self::InvalidPreset => "invalid-preset",
            Self::TooManyPresets => "too-many-presets",
            Self::NoQuickJob => "no-quick-job",
            Self::NoImagesFound => "no-images-found",
            Self::FolderTooLarge => "folder-too-large",
        }
    }
}

impl fmt::Display for ExtractionError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(self.code())
    }
}

impl std::error::Error for ExtractionError {}
