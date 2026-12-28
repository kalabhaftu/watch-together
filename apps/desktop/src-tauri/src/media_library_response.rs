use std::collections::HashSet;

use serde_json::Value;

use crate::validation::validate_room_id;
use crate::ApiError;

pub(crate) const MAX_MEDIA_ASSET_BYTES: u64 = 2 * 1024 * 1024 * 1024;
const MAX_MEDIA_ASSET_SUBTITLE_BYTES: u64 = 4 * 1024 * 1024;
const MAX_MEDIA_LIBRARY_ITEMS: usize = 1_000;
const MAX_ACTIVE_MEDIA_UPLOADS: usize = 2;
pub(crate) const MEDIA_UPLOAD_PART_BYTES: u64 = 4 * 1024 * 1024;

#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) struct MediaAsset {
    pub(crate) id: String,
    pub(crate) file_name: String,
    pub(crate) file_size_bytes: u64,
    pub(crate) subtitle_bytes: u64,
    pub(crate) sha256: String,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) struct MediaUploadPart {
    pub(crate) part_number: u64,
    pub(crate) size_bytes: u64,
    pub(crate) sha256: String,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) struct MediaUploadSession {
    pub(crate) id: String,
    pub(crate) client_upload_id: String,
    pub(crate) file_name: String,
    pub(crate) file_size_bytes: u64,
    pub(crate) part_count: u64,
    pub(crate) completed_parts: Vec<MediaUploadPart>,
    pub(crate) completion_state: MediaUploadCompletionState,
    pub(crate) completion_error: Option<MediaUploadCompletionError>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum MediaUploadCompletionState {
    Uploading,
    Processing,
    Failed,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum MediaUploadCompletionError {
    PartMissing,
    InvalidContainer,
    StorageError,
}

pub(crate) enum MediaUploadStatusResponse {
    Upload(MediaUploadSession),
    Item(MediaAsset),
}

pub(crate) fn validate_media_library_response(value: &Value) -> Result<(), ApiError> {
    let response = value
        .as_object()
        .filter(|response| response.len() == 1)
        .ok_or_else(ApiError::response)?;
    let items = response
        .get("items")
        .and_then(Value::as_array)
        .filter(|items| items.len() <= MAX_MEDIA_LIBRARY_ITEMS)
        .ok_or_else(ApiError::response)?;
    let mut seen_ids = HashSet::with_capacity(items.len());
    for item in items {
        let parsed = read_media_asset(item)?;
        if !seen_ids.insert(parsed.id) {
            return Err(ApiError::response());
        }
    }
    Ok(())
}

pub(crate) fn read_media_asset_by_id(
    value: &Value,
    expected_id: &str,
) -> Result<MediaAsset, ApiError> {
    validate_media_library_response(value)?;
    let items = value
        .as_object()
        .and_then(|response| response.get("items"))
        .and_then(Value::as_array)
        .ok_or_else(ApiError::response)?;
    let asset_value = items
        .iter()
        .find(|item| item.get("id").and_then(Value::as_str) == Some(expected_id))
        .ok_or_else(ApiError::response)?;
    let asset = read_media_asset(asset_value)?;
    if asset.id != expected_id {
        return Err(ApiError::response());
    }
    Ok(asset)
}

pub(crate) fn validate_media_uploads_response(value: &Value) -> Result<(), ApiError> {
    let response = value
        .as_object()
        .filter(|response| response.len() == 1)
        .ok_or_else(ApiError::response)?;
    let uploads = response
        .get("uploads")
        .and_then(Value::as_array)
        .filter(|uploads| uploads.len() <= MAX_ACTIVE_MEDIA_UPLOADS)
        .ok_or_else(ApiError::response)?;
    let mut seen_ids = HashSet::with_capacity(uploads.len());
    for upload in uploads {
        let session = read_media_upload_session(upload)?;
        if !seen_ids.insert(session.id) {
            return Err(ApiError::response());
        }
    }
    Ok(())
}

pub(crate) fn read_media_upload_status_response(
    value: &Value,
    expected_id: &str,
) -> Result<MediaUploadStatusResponse, ApiError> {
    let response = value
        .as_object()
        .filter(|response| response.len() == 1)
        .ok_or_else(ApiError::response)?;
    if let Some(upload) = response.get("upload") {
        let session = read_media_upload_session(upload)?;
        if session.id != expected_id.to_ascii_lowercase() {
            return Err(ApiError::response());
        }
        return Ok(MediaUploadStatusResponse::Upload(session));
    }
    let asset = read_media_asset(response.get("item").ok_or_else(ApiError::response)?)?;
    if asset.id != expected_id.to_ascii_lowercase() {
        return Err(ApiError::response());
    }
    Ok(MediaUploadStatusResponse::Item(asset))
}

pub(crate) fn validate_create_media_upload_response(
    value: &Value,
    client_upload_id: &str,
    file_name: &str,
    file_size_bytes: u64,
    expected_sha256: &str,
) -> Result<(), ApiError> {
    let response = value
        .as_object()
        .filter(|response| response.len() == 1)
        .ok_or_else(ApiError::response)?;
    if let Some(upload) = response.get("upload") {
        let session = read_media_upload_session(upload)?;
        if session.client_upload_id != client_upload_id.to_ascii_lowercase()
            || session.file_name != file_name
            || session.file_size_bytes != file_size_bytes
        {
            return Err(ApiError::response());
        }
        return Ok(());
    }
    let item = read_media_asset(response.get("item").ok_or_else(ApiError::response)?)?;
    if item.file_name != file_name
        || item.file_size_bytes != file_size_bytes
        || item.sha256 != expected_sha256
    {
        return Err(ApiError::response());
    }
    Ok(())
}

pub(crate) fn validate_media_asset_matches(
    asset: &MediaAsset,
    file_name: &str,
    file_size_bytes: u64,
    sha256: &str,
) -> Result<(), ApiError> {
    if asset.file_name != file_name
        || asset.file_size_bytes != file_size_bytes
        || asset.sha256 != sha256
    {
        return Err(ApiError::response());
    }
    Ok(())
}

pub(crate) fn validate_media_part_response(
    value: &Value,
    expected_part: &MediaUploadPart,
) -> Result<(), ApiError> {
    let part = value
        .as_object()
        .filter(|part| part.len() == 3)
        .ok_or_else(ApiError::response)?;
    if part.get("partNumber").and_then(Value::as_u64) != Some(expected_part.part_number)
        || part.get("sizeBytes").and_then(Value::as_u64) != Some(expected_part.size_bytes)
        || part.get("sha256").and_then(Value::as_str) != Some(expected_part.sha256.as_str())
    {
        return Err(ApiError::response());
    }
    Ok(())
}

pub(crate) fn validate_media_upload_input(
    client_upload_id: &str,
    file_name: &str,
    file_size_bytes: u64,
) -> Result<(), ApiError> {
    validate_room_id(client_upload_id)
        .map_err(|_| ApiError::validation("Upload identifier is invalid."))?;
    if !is_supported_file_name(file_name) {
        return Err(ApiError::validation("Choose a supported video file."));
    }
    if !(1..=MAX_MEDIA_ASSET_BYTES).contains(&file_size_bytes) {
        return Err(ApiError::validation(
            "Video files must be between 1 byte and 2 GiB.",
        ));
    }
    Ok(())
}

pub(crate) fn is_supported_file_name(value: &str) -> bool {
    if value.is_empty()
        || value.encode_utf16().count() > 180
        || value
            .chars()
            .any(|character| matches!(character, '/' | '\\') || is_forbidden_control(character))
    {
        return false;
    }
    let lower = value.to_ascii_lowercase();
    [".mp4", ".m4v", ".mov", ".webm", ".mkv"]
        .iter()
        .any(|extension| lower.ends_with(extension))
}

fn read_media_upload_session(value: &Value) -> Result<MediaUploadSession, ApiError> {
    let upload = value
        .as_object()
        .filter(|upload| upload.len() == 10)
        .ok_or_else(ApiError::response)?;
    let id = read_uuid(upload.get("id"))?;
    let client_upload_id = read_uuid(upload.get("clientUploadId"))?;
    let file_name = upload
        .get("fileName")
        .and_then(Value::as_str)
        .filter(|name| is_supported_file_name(name))
        .ok_or_else(ApiError::response)?
        .to_owned();
    let file_size_bytes = upload
        .get("fileSizeBytes")
        .and_then(Value::as_u64)
        .filter(|size| (1..=MAX_MEDIA_ASSET_BYTES).contains(size))
        .ok_or_else(ApiError::response)?;
    if upload.get("partSizeBytes").and_then(Value::as_u64) != Some(MEDIA_UPLOAD_PART_BYTES) {
        return Err(ApiError::response());
    }
    let part_count = file_size_bytes.div_ceil(MEDIA_UPLOAD_PART_BYTES);
    if upload.get("partCount").and_then(Value::as_u64) != Some(part_count) {
        return Err(ApiError::response());
    }

    let completed_values = upload
        .get("completedParts")
        .and_then(Value::as_array)
        .filter(|parts| parts.len() <= part_count as usize)
        .ok_or_else(ApiError::response)?;
    let mut completed_parts = Vec::with_capacity(completed_values.len());
    let mut seen_parts = HashSet::with_capacity(completed_values.len());
    for value in completed_values {
        let part = value
            .as_object()
            .filter(|part| part.len() == 3)
            .ok_or_else(ApiError::response)?;
        let part_number = part
            .get("partNumber")
            .and_then(Value::as_u64)
            .filter(|number| *number < part_count)
            .ok_or_else(ApiError::response)?;
        if !seen_parts.insert(part_number) {
            return Err(ApiError::response());
        }
        let expected_size = if part_number == part_count - 1 {
            file_size_bytes - part_number * MEDIA_UPLOAD_PART_BYTES
        } else {
            MEDIA_UPLOAD_PART_BYTES
        };
        let size_bytes = part
            .get("sizeBytes")
            .and_then(Value::as_u64)
            .filter(|size| *size == expected_size)
            .ok_or_else(ApiError::response)?;
        let sha256 = part
            .get("sha256")
            .and_then(Value::as_str)
            .filter(|digest| is_sha256(digest))
            .ok_or_else(ApiError::response)?
            .to_owned();
        completed_parts.push(MediaUploadPart {
            part_number,
            size_bytes,
            sha256,
        });
    }
    completed_parts.sort_by_key(|part| part.part_number);

    let expires_at = upload
        .get("expiresAt")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    if !is_utc_timestamp(expires_at) {
        return Err(ApiError::response());
    }

    let completion_state = match upload.get("completionState").and_then(Value::as_str) {
        Some("uploading") => MediaUploadCompletionState::Uploading,
        Some("processing") => MediaUploadCompletionState::Processing,
        Some("failed") => MediaUploadCompletionState::Failed,
        _ => return Err(ApiError::response()),
    };
    let completion_error = match upload.get("completionError") {
        Some(Value::Null) => None,
        Some(Value::String(value)) if value == "part_missing" => {
            Some(MediaUploadCompletionError::PartMissing)
        }
        Some(Value::String(value)) if value == "invalid_container" => {
            Some(MediaUploadCompletionError::InvalidContainer)
        }
        Some(Value::String(value)) if value == "storage_error" => {
            Some(MediaUploadCompletionError::StorageError)
        }
        _ => return Err(ApiError::response()),
    };
    if (completion_state == MediaUploadCompletionState::Processing && completion_error.is_some())
        || (completion_state == MediaUploadCompletionState::Failed
            && completion_error != Some(MediaUploadCompletionError::InvalidContainer))
        || (completion_state != MediaUploadCompletionState::Failed
            && completion_error == Some(MediaUploadCompletionError::InvalidContainer))
    {
        return Err(ApiError::response());
    }

    Ok(MediaUploadSession {
        id,
        client_upload_id,
        file_name,
        file_size_bytes,
        part_count,
        completed_parts,
        completion_state,
        completion_error,
    })
}

fn read_media_asset(value: &Value) -> Result<MediaAsset, ApiError> {
    let asset = value
        .as_object()
        .filter(|asset| asset.len() == 8)
        .ok_or_else(ApiError::response)?;
    let id = read_uuid(asset.get("id"))?;
    let file_name = asset
        .get("fileName")
        .and_then(Value::as_str)
        .filter(|name| is_supported_file_name(name))
        .ok_or_else(ApiError::response)?
        .to_owned();
    let file_size_bytes = asset
        .get("fileSizeBytes")
        .and_then(Value::as_u64)
        .filter(|size| (1..=MAX_MEDIA_ASSET_BYTES).contains(size))
        .ok_or_else(ApiError::response)?;
    let subtitle_bytes = asset
        .get("subtitleBytes")
        .and_then(Value::as_u64)
        .filter(|size| *size <= MAX_MEDIA_ASSET_SUBTITLE_BYTES)
        .ok_or_else(ApiError::response)?;
    let sha256 = asset
        .get("sha256")
        .and_then(Value::as_str)
        .filter(|digest| is_sha256(digest))
        .ok_or_else(ApiError::response)?
        .to_owned();
    let created_at = asset
        .get("createdAt")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    if !is_utc_timestamp(created_at) {
        return Err(ApiError::response());
    }
    if asset.get("thumbnailAvailable").and_then(Value::as_bool).is_none() {
        return Err(ApiError::response());
    }
    match asset.get("deleteAt") {
        Some(Value::Null) => {}
        Some(Value::String(value)) if is_utc_timestamp(value) => {}
        _ => return Err(ApiError::response()),
    }
    Ok(MediaAsset {
        id,
        file_name,
        file_size_bytes,
        subtitle_bytes,
        sha256,
    })
}

fn read_uuid(value: Option<&Value>) -> Result<String, ApiError> {
    let value = value
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_room_id(value).map_err(|_| ApiError::response())?;
    Ok(value.to_ascii_lowercase())
}

fn is_sha256(value: &str) -> bool {
    value.len() == 64
        && value
            .bytes()
            .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
}

fn is_forbidden_control(character: char) -> bool {
    matches!(character as u32, 0x0000..=0x001f | 0x007f..=0x009f)
}

fn is_utc_timestamp(value: &str) -> bool {
    let bytes = value.as_bytes();
    if bytes.len() != 24
        || bytes[4] != b'-'
        || bytes[7] != b'-'
        || bytes[10] != b'T'
        || bytes[13] != b':'
        || bytes[16] != b':'
        || bytes[19] != b'.'
        || bytes[23] != b'Z'
        || !bytes.iter().enumerate().all(|(index, byte)| {
            matches!(index, 4 | 7 | 10 | 13 | 16 | 19 | 23) || byte.is_ascii_digit()
        })
    {
        return false;
    }
    let component = |start: usize, end: usize| value[start..end].parse::<u32>().ok();
    let Some(year) = component(0, 4) else {
        return false;
    };
    let Some(month) = component(5, 7) else {
        return false;
    };
    let Some(day) = component(8, 10) else {
        return false;
    };
    let Some(hour) = component(11, 13) else {
        return false;
    };
    let Some(minute) = component(14, 16) else {
        return false;
    };
    let Some(second) = component(17, 19) else {
        return false;
    };
    let leap_year = year % 4 == 0 && (year % 100 != 0 || year % 400 == 0);
    let days_in_month = match month {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        2 if leap_year => 29,
        2 => 28,
        _ => return false,
    };
    year > 0 && (1..=days_in_month).contains(&day) && hour <= 23 && minute <= 59 && second <= 59
}
