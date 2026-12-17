use std::collections::HashSet;

use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use crate::api_transport::{
    request_message_attachment_delete, request_message_attachment_download,
    request_message_attachment_upload,
};
use crate::validation::validate_room_id;
use crate::{current_config, request_json, ApiConfig, ApiError, DesktopApiState};

const MAX_ATTACHMENT_COUNT: usize = 5;
const MAX_ATTACHMENT_BYTES: usize = 4_194_304;

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_upload_message_attachment(
    scope_kind: String,
    scope_id: String,
    expected_account_id: String,
    file_name: String,
    bytes: Vec<u8>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    let scope_id = validate_id(&scope_id, "Message destination identifier is invalid.")?;
    let expected_account_id = validate_id(&expected_account_id, "Account identifier is invalid.")?;
    validate_file_name(&file_name)?;
    if bytes.is_empty() || bytes.len() > MAX_ATTACHMENT_BYTES {
        return Err(ApiError::validation(
            "Each attachment must be between 1 byte and 4 MiB.",
        ));
    }
    let scope_segment = match scope_kind.as_str() {
        "room" => "rooms",
        "conversation" => "conversations",
        _ => return Err(ApiError::validation("Message destination type is invalid.")),
    };

    let config = current_config(&state)?;
    ensure_active_account(&config, &expected_account_id).await?;
    let upload_size = bytes.len();
    let response = request_message_attachment_upload(
        &config,
        &format!("message-attachments/{scope_segment}/{scope_id}"),
        &encode_file_name(&file_name, true),
        bytes,
    )
    .await?;
    validate_upload_response(&response, &file_name, upload_size)?;
    let active_config = current_config(&state)?;
    ensure_active_account(&active_config, &expected_account_id).await?;
    Ok(response)
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_discard_message_attachment(
    attachment_id: String,
    expected_account_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<(), ApiError> {
    let attachment_id = validate_id(&attachment_id, "Message attachment identifier is invalid.")?;
    let expected_account_id = validate_id(&expected_account_id, "Account identifier is invalid.")?;
    let config = current_config(&state)?;
    ensure_active_account(&config, &expected_account_id).await?;
    request_message_attachment_delete(&config, &format!("message-attachments/{attachment_id}"))
        .await
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_download_message_attachment(
    attachment_id: String,
    expected_account_id: String,
    file_name: String,
    media_type: String,
    size_bytes: u64,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    let attachment_id = validate_id(&attachment_id, "Message attachment identifier is invalid.")?;
    let expected_account_id = validate_id(&expected_account_id, "Account identifier is invalid.")?;
    validate_file_name(&file_name)?;
    if !is_attachment_media_type(&media_type)
        || !(1..=MAX_ATTACHMENT_BYTES as u64).contains(&size_bytes)
    {
        return Err(ApiError::validation(
            "Message attachment metadata is invalid.",
        ));
    }

    let config = current_config(&state)?;
    ensure_active_account(&config, &expected_account_id).await?;
    let response = request_message_attachment_download(
        &config,
        &format!("message-attachments/{attachment_id}"),
        MAX_ATTACHMENT_BYTES,
    )
    .await?;
    validate_download_response(&response, &file_name, &media_type, size_bytes)?;
    let active_config = current_config(&state)?;
    ensure_active_account(&active_config, &expected_account_id).await?;
    let response_media_type = if is_inline_media_type(&media_type) {
        media_type
    } else {
        "application/octet-stream".to_owned()
    };
    Ok(json!({
        "mediaType": response_media_type,
        "sizeBytes": size_bytes,
        "bytes": response.bytes,
    }))
}

pub(crate) fn normalize_message_attachment_ids(
    attachment_ids: Option<Vec<String>>,
) -> Result<Vec<String>, ApiError> {
    let Some(attachment_ids) = attachment_ids else {
        return Ok(Vec::new());
    };
    if attachment_ids.len() > MAX_ATTACHMENT_COUNT {
        return Err(ApiError::validation(
            "A message can include up to five attachments.",
        ));
    }
    let mut normalized = Vec::with_capacity(attachment_ids.len());
    let mut unique = HashSet::with_capacity(attachment_ids.len());
    for attachment_id in attachment_ids {
        let id = validate_id(&attachment_id, "Message attachment identifier is invalid.")?;
        if !unique.insert(id.clone()) {
            return Err(ApiError::validation(
                "Message attachment identifiers must be unique.",
            ));
        }
        normalized.push(id);
    }
    Ok(normalized)
}

pub(crate) fn read_response_message_attachment_ids(
    message: &Value,
) -> Result<Vec<String>, ApiError> {
    let Some(value) = message.get("attachments") else {
        return Ok(Vec::new());
    };
    let attachments = value
        .as_array()
        .filter(|attachments| attachments.len() <= MAX_ATTACHMENT_COUNT)
        .ok_or_else(ApiError::response)?;
    let mut ids = Vec::with_capacity(attachments.len());
    let mut unique = HashSet::with_capacity(attachments.len());
    for attachment in attachments {
        let attachment_id = attachment
            .as_object()
            .and_then(|attachment| attachment.get("id"))
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?;
        let attachment_id = validate_id(
            attachment_id,
            "The attachment service returned an invalid identifier.",
        )?;
        if !unique.insert(attachment_id.clone()) {
            return Err(ApiError::response());
        }
        ids.push(attachment_id);
    }
    Ok(ids)
}

async fn ensure_active_account(
    config: &ApiConfig,
    expected_account_id: &str,
) -> Result<(), ApiError> {
    let response = request_json(config, Method::GET, "auth/me", None).await?;
    let user_id = response
        .as_object()
        .filter(|object| object.len() == 1)
        .and_then(|object| object.get("user"))
        .and_then(Value::as_object)
        .and_then(|user| user.get("id"))
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    let user_id = validate_id(user_id, "The active account response is invalid.")?;
    if user_id != expected_account_id {
        return Err(ApiError::validation(
            "The active account changed. Refresh the conversation and try again.",
        ));
    }
    Ok(())
}

fn validate_upload_response(
    response: &Value,
    expected_file_name: &str,
    expected_size: usize,
) -> Result<(), ApiError> {
    let attachment = response
        .as_object()
        .filter(|object| object.len() == 1)
        .and_then(|object| object.get("attachment"))
        .and_then(Value::as_object)
        .filter(|attachment| attachment.len() == 4)
        .ok_or_else(ApiError::response)?;
    let id = attachment
        .get("id")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_id(id, "The attachment service returned an invalid identifier.")?;
    let file_name = attachment
        .get("fileName")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    if file_name != expected_file_name || !is_safe_file_name(file_name) {
        return Err(ApiError::response());
    }
    if !attachment
        .get("mediaType")
        .and_then(Value::as_str)
        .is_some_and(is_attachment_media_type)
        || attachment.get("sizeBytes").and_then(Value::as_u64) != Some(expected_size as u64)
    {
        return Err(ApiError::response());
    }
    Ok(())
}

fn validate_download_response(
    response: &crate::api_transport::MessageAttachmentDownloadResponse,
    file_name: &str,
    media_type: &str,
    size_bytes: u64,
) -> Result<(), ApiError> {
    let expected_type = if is_inline_media_type(media_type) {
        media_type
    } else {
        "application/octet-stream"
    };
    let content_type = response
        .content_type
        .as_deref()
        .and_then(|value| value.split(';').next())
        .map(str::trim);
    let expected_disposition = if is_inline_media_type(media_type) {
        "inline".to_owned()
    } else {
        format!(
            "attachment; filename*=UTF-8''{}",
            encode_file_name(file_name, false)
        )
    };
    if content_type != Some(expected_type)
        || response.content_disposition.as_deref() != Some(expected_disposition.as_str())
        || response.content_length != Some(size_bytes)
        || response.bytes.len() as u64 != size_bytes
        || response.bytes.len() > MAX_ATTACHMENT_BYTES
        || response.cache_control.as_deref() != Some("private, no-store")
        || !response.vary.as_deref().is_some_and(|value| {
            value
                .split(',')
                .any(|part| part.trim().eq_ignore_ascii_case("cookie"))
        })
        || !response
            .nosniff
            .as_deref()
            .is_some_and(|value| value.eq_ignore_ascii_case("nosniff"))
    {
        return Err(ApiError::response());
    }
    Ok(())
}

fn validate_id(value: &str, message: &'static str) -> Result<String, ApiError> {
    validate_room_id(value).map_err(|_| ApiError::validation(message))?;
    let bytes = value.as_bytes();
    if !matches!(bytes[14].to_ascii_lowercase(), b'1'..=b'8')
        || !matches!(bytes[19].to_ascii_lowercase(), b'8' | b'9' | b'a' | b'b')
    {
        return Err(ApiError::validation(message));
    }
    Ok(value.to_ascii_lowercase())
}

fn validate_file_name(value: &str) -> Result<(), ApiError> {
    if !is_safe_file_name(value) {
        return Err(ApiError::validation("The attachment filename is invalid."));
    }
    Ok(())
}

fn is_safe_file_name(value: &str) -> bool {
    !value.is_empty()
        && value.chars().count() <= 255
        && !value.trim().is_empty()
        && !matches!(value, "." | "..")
        && !value
            .chars()
            .any(|character| character.is_control() || matches!(character, '/' | '\\'))
}

fn is_attachment_media_type(value: &str) -> bool {
    is_inline_media_type(value) || value == "application/octet-stream"
}

fn is_inline_media_type(value: &str) -> bool {
    matches!(
        value,
        "image/png" | "image/jpeg" | "image/gif" | "image/webp"
    )
}

fn encode_file_name(value: &str, encode_uri_component: bool) -> String {
    let mut encoded = String::with_capacity(value.len());
    for byte in value.bytes() {
        let unreserved = byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.' | b'~');
        let upload_safe = encode_uri_component && matches!(byte, b'!' | b'*' | b'\'' | b'(' | b')');
        if unreserved || upload_safe {
            encoded.push(byte as char);
        } else {
            use std::fmt::Write as _;
            let _ = write!(encoded, "%{byte:02X}");
        }
    }
    encoded
}
