use extractor_core::errors::ExtractionError;
use extractor_core::header_text::percent_decode;
use tauri::ipc::{InvokeBody, Request};

use crate::command_error::CommandError;

fn invalid_request() -> CommandError {
    ExtractionError::InvalidRequest.into()
}

/// Photos arrive as a raw binary body, never as JSON arrays of numbers.
pub fn raw_body<'a>(request: &'a Request<'_>) -> Result<&'a [u8], CommandError> {
    match request.body() {
        InvokeBody::Raw(bytes) => Ok(bytes),
        InvokeBody::Json(_) => Err(invalid_request()),
    }
}

fn header_text<'a>(request: &'a Request<'_>, name: &str) -> Result<&'a str, CommandError> {
    let value = request.headers().get(name).ok_or_else(invalid_request)?;
    value.to_str().map_err(|_| invalid_request())
}

/// Display-only name, sent percent-encoded. It is never used as a path.
pub fn file_name_header(request: &Request<'_>) -> Result<String, CommandError> {
    percent_decode(header_text(request, "x-file-name")?).ok_or_else(invalid_request)
}

/// A save request carries the hidden stamp data first and the image after it; the header tells where the image starts.
/// No header means there is no stamp data.
pub fn split_payload_and_image<'a>(request: &'a Request<'_>, body: &'a [u8]) -> Result<(&'a [u8], &'a [u8]), CommandError> {
    let Some(value) = request.headers().get("x-payload-length") else {
        return Ok((&[], body));
    };
    let length: usize = value.to_str().map_err(|_| invalid_request())?.parse().map_err(|_| invalid_request())?;
    if length > body.len() {
        return Err(invalid_request());
    }
    Ok(body.split_at(length))
}

pub fn batch_index_header(request: &Request<'_>) -> Result<usize, CommandError> {
    header_text(request, "x-batch-index")?.parse().map_err(|_| invalid_request())
}
