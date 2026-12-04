use std::collections::HashSet;

use reqwest::Method;
use serde_json::Value;
use tauri::State;

use crate::validation::validate_room_id;
use crate::{current_config, request_json, ApiError, DesktopApiState};

const MAX_MEDIA_ASSET_BYTES: u64 = 2 * 1024 * 1024 * 1024;
const MAX_MEDIA_LIBRARY_ITEMS: usize = 1_000;
const MAX_ACTIVE_MEDIA_UPLOADS: usize = 2;
const MEDIA_UPLOAD_PART_BYTES: u64 = 4 * 1024 * 1024;

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_list_media_library(
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    let response =
        request_json(&current_config(&state)?, Method::GET, "media-library", None).await?;
    validate_library(response)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_delete_media_asset(
    asset_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&asset_id)
        .map_err(|_| ApiError::validation("Media identifier is invalid."))?;
    let asset_id = asset_id.to_ascii_lowercase();
    let response = request_json(
        &current_config(&state)?,
        Method::DELETE,
        &format!("media-library/{asset_id}"),
        None,
    )
    .await?;
    let response = response.as_object().filter(|object| {
        object.len() == 1 && object.get("deleted").and_then(Value::as_bool) == Some(true)
    });
    if response.is_none() {
        return Err(ApiError::response());
    }
    Ok(serde_json::json!({ "deleted": true }))
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_list_media_uploads(
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    let response = request_json(
        &current_config(&state)?,
        Method::GET,
        "media-library/uploads",
        None,
    )
    .await?;
    validate_uploads(response)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_cancel_media_upload(
    upload_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&upload_id)
        .map_err(|_| ApiError::validation("Upload identifier is invalid."))?;
    let upload_id = upload_id.to_ascii_lowercase();
    let response = request_json(
        &current_config(&state)?,
        Method::DELETE,
        &format!("media-library/uploads/{upload_id}"),
        None,
    )
    .await?;
    let response = response.as_object().filter(|object| {
        object.len() == 1 && object.get("cancelled").and_then(Value::as_bool) == Some(true)
    });
    if response.is_none() {
        return Err(ApiError::response());
    }
    Ok(serde_json::json!({ "cancelled": true }))
}

fn validate_library(value: Value) -> Result<Value, ApiError> {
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
        validate_asset(item)?;
        let id = item
            .get("id")
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?;
        if !seen_ids.insert(id.to_ascii_lowercase()) {
            return Err(ApiError::response());
        }
    }
    Ok(value)
}

fn validate_asset(value: &Value) -> Result<(), ApiError> {
    let asset = value
        .as_object()
        .filter(|asset| asset.len() == 5)
        .ok_or_else(ApiError::response)?;
    let id = asset
        .get("id")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_room_id(id).map_err(|_| ApiError::response())?;

    asset
        .get("fileName")
        .and_then(Value::as_str)
        .filter(|name| is_supported_file_name(name))
        .ok_or_else(ApiError::response)?;

    asset
        .get("fileSizeBytes")
        .and_then(Value::as_u64)
        .filter(|size| (1..=MAX_MEDIA_ASSET_BYTES).contains(size))
        .ok_or_else(ApiError::response)?;

    asset
        .get("sha256")
        .and_then(Value::as_str)
        .filter(|digest| is_sha256(digest))
        .ok_or_else(ApiError::response)?;

    if !asset
        .get("createdAt")
        .and_then(Value::as_str)
        .is_some_and(is_utc_timestamp)
    {
        return Err(ApiError::response());
    }
    Ok(())
}

fn validate_uploads(value: Value) -> Result<Value, ApiError> {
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
        validate_upload_session(upload)?;
        let id = upload
            .get("id")
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?;
        if !seen_ids.insert(id.to_ascii_lowercase()) {
            return Err(ApiError::response());
        }
    }
    Ok(value)
}

fn validate_upload_session(value: &Value) -> Result<(), ApiError> {
    let upload = value
        .as_object()
        .filter(|upload| upload.len() == 8)
        .ok_or_else(ApiError::response)?;
    for field in ["id", "clientUploadId"] {
        let id = upload
            .get(field)
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?;
        validate_room_id(id).map_err(|_| ApiError::response())?;
    }

    upload
        .get("fileName")
        .and_then(Value::as_str)
        .filter(|name| is_supported_file_name(name))
        .ok_or_else(ApiError::response)?;

    let file_size = upload
        .get("fileSizeBytes")
        .and_then(Value::as_u64)
        .filter(|size| (1..=MAX_MEDIA_ASSET_BYTES).contains(size))
        .ok_or_else(ApiError::response)?;
    if upload.get("partSizeBytes").and_then(Value::as_u64) != Some(MEDIA_UPLOAD_PART_BYTES) {
        return Err(ApiError::response());
    }

    let part_count = file_size.div_ceil(MEDIA_UPLOAD_PART_BYTES);
    if upload.get("partCount").and_then(Value::as_u64) != Some(part_count) {
        return Err(ApiError::response());
    }

    let completed_parts = upload
        .get("completedParts")
        .and_then(Value::as_array)
        .filter(|parts| parts.len() <= part_count as usize)
        .ok_or_else(ApiError::response)?;
    let mut seen_parts = HashSet::with_capacity(completed_parts.len());
    for part in completed_parts {
        let part = part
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
            file_size - part_number * MEDIA_UPLOAD_PART_BYTES
        } else {
            MEDIA_UPLOAD_PART_BYTES
        };
        if part.get("sizeBytes").and_then(Value::as_u64) != Some(expected_size)
            || !part
                .get("sha256")
                .and_then(Value::as_str)
                .is_some_and(is_sha256)
        {
            return Err(ApiError::response());
        }
    }

    if !upload
        .get("expiresAt")
        .and_then(Value::as_str)
        .is_some_and(is_utc_timestamp)
    {
        return Err(ApiError::response());
    }
    Ok(())
}

fn is_sha256(value: &str) -> bool {
    value.len() == 64
        && value
            .bytes()
            .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
}

fn is_supported_file_name(value: &str) -> bool {
    if value.encode_utf16().count() > 180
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
