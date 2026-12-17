use reqwest::Method;
use serde_json::{json, Value};
use std::collections::HashSet;
use tauri::State;

use crate::message_attachments::{
    normalize_message_attachment_ids, read_response_message_attachment_ids,
};
use crate::validation::{validate_message_content, validate_message_cursor, validate_room_id};
use crate::{current_config, request_json, valid_utc_timestamp, ApiError, DesktopApiState};

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_room_messages(
    room_id: String,
    cursor: Option<String>,
    after: Option<String>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    if cursor.is_some() && after.is_some() {
        return Err(ApiError::validation(
            "Use either a history cursor or a message update cursor, not both.",
        ));
    }
    let mut path = format!("rooms/{room_id}/messages?limit=50");
    if let Some(value) = cursor {
        validate_message_cursor(&value)?;
        path.push_str("&cursor=");
        path.push_str(&value);
    }
    if let Some(value) = after {
        validate_message_cursor(&value)?;
        path.push_str("&after=");
        path.push_str(&value);
    }

    let result = request_json(&current_config(&state)?, Method::GET, &path, None).await?;
    validate_message_page(result, &room_id)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_post_room_message(
    room_id: String,
    content: String,
    client_message_id: String,
    expected_account_id: String,
    reply_to_message_id: Option<String>,
    attachment_ids: Option<Vec<String>>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_message_uuid(&room_id)?;
    validate_message_uuid(&client_message_id)?;
    validate_message_uuid(&expected_account_id)?;
    let attachment_ids = normalize_message_attachment_ids(attachment_ids)?;
    if !content.is_empty() || attachment_ids.is_empty() {
        validate_message_content(&content)?;
    }
    if let Some(reply_to_message_id) = &reply_to_message_id {
        validate_message_uuid(reply_to_message_id)?;
    }
    let mut request_body = json!({
        "content": &content,
        "clientMessageId": &client_message_id,
        "expectedAccountId": &expected_account_id,
    });
    if let Some(reply_to_message_id) = &reply_to_message_id {
        request_body["replyToMessageId"] = json!(reply_to_message_id);
    }
    if !attachment_ids.is_empty() {
        request_body["attachmentIds"] = json!(&attachment_ids);
    }
    let result = request_json(
        &current_config(&state)?,
        Method::POST,
        &format!("rooms/{room_id}/messages"),
        Some(request_body),
    )
    .await?;
    let object = result
        .as_object()
        .filter(|object| object.len() == 1)
        .ok_or_else(ApiError::response)?;
    let message = object.get("message").ok_or_else(ApiError::response)?;
    validate_room_message(message, &room_id)?;
    let returned_attachment_ids = read_response_message_attachment_ids(message)?;
    let sender_id = message
        .get("sender")
        .and_then(Value::as_object)
        .and_then(|sender| sender.get("userId"))
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    let reply_to_matches = match (&reply_to_message_id, message.get("replyTo")) {
        (None, Some(reply_to)) => reply_to.is_null(),
        (Some(expected_id), Some(reply_to)) => reply_to
            .get("id")
            .and_then(Value::as_str)
            .is_some_and(|actual_id| actual_id.eq_ignore_ascii_case(expected_id)),
        _ => false,
    };
    let returned_content = message.get("content").and_then(Value::as_str);
    if returned_content != Some(content.as_str())
        || !sender_id.eq_ignore_ascii_case(&expected_account_id)
        || !reply_to_matches
        || returned_attachment_ids != attachment_ids
    {
        return Err(ApiError::response());
    }
    Ok(json!({ "message": message }))
}

fn validate_message_uuid(value: &str) -> Result<(), ApiError> {
    validate_room_id(value)?;
    let bytes = value.as_bytes();
    if !matches!(bytes[14].to_ascii_lowercase(), b'1'..=b'8')
        || !matches!(bytes[19].to_ascii_lowercase(), b'8' | b'9' | b'a' | b'b')
    {
        return Err(ApiError::validation("A valid UUID is required."));
    }
    Ok(())
}

pub(crate) fn validate_message_page(value: Value, room_id: &str) -> Result<Value, ApiError> {
    let object = value
        .as_object()
        .filter(|object| object.len() == 3)
        .ok_or_else(ApiError::response)?;
    let messages = object
        .get("messages")
        .and_then(Value::as_array)
        .filter(|messages| messages.len() <= 50)
        .ok_or_else(ApiError::response)?;
    let next_cursor = object.get("nextCursor").ok_or_else(ApiError::response)?;
    if !next_cursor.is_null() {
        validate_message_cursor(next_cursor.as_str().ok_or_else(ApiError::response)?)
            .map_err(|_| ApiError::response())?;
    }
    validate_message_cursor(
        object
            .get("latestCursor")
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?,
    )
    .map_err(|_| ApiError::response())?;

    for message in messages {
        validate_room_message(message, room_id)?;
    }
    Ok(value)
}

pub(crate) fn validate_room_message(value: &Value, expected_room_id: &str) -> Result<(), ApiError> {
    let message = value
        .as_object()
        .filter(|message| matches!(message.len(), 9 | 10))
        .ok_or_else(ApiError::response)?;
    if (message.len() == 10) != message.contains_key("attachments") {
        return Err(ApiError::response());
    }
    let id = message
        .get("id")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_room_id(id).map_err(|_| ApiError::response())?;

    let room_id = message
        .get("roomId")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    if !room_id.eq_ignore_ascii_case(expected_room_id) {
        return Err(ApiError::response());
    }
    validate_room_id(room_id).map_err(|_| ApiError::response())?;

    let _sequence = message
        .get("sequence")
        .and_then(Value::as_u64)
        .filter(|sequence| *sequence > 0 && *sequence <= 9_007_199_254_740_991)
        .ok_or_else(ApiError::response)?;

    let content = message
        .get("content")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    let attachments = message
        .get("attachments")
        .map(validate_message_attachments)
        .transpose()?
        .unwrap_or(0);
    let deleted_at = message.get("deletedAt").ok_or_else(ApiError::response)?;
    if deleted_at.is_null() {
        if content.is_empty() {
            if attachments == 0 {
                return Err(ApiError::response());
            }
        } else {
            validate_message_content(content).map_err(|_| ApiError::response())?;
        }
    } else if !content.is_empty() || attachments != 0 {
        return Err(ApiError::response());
    }

    let _created_at = message
        .get("createdAt")
        .and_then(Value::as_str)
        .filter(|value| valid_utc_timestamp(value))
        .ok_or_else(ApiError::response)?;

    let edited_at = message.get("editedAt").ok_or_else(ApiError::response)?;
    if !(edited_at.is_null() || edited_at.as_str().is_some_and(valid_utc_timestamp))
        || !(deleted_at.is_null() || deleted_at.as_str().is_some_and(valid_utc_timestamp))
    {
        return Err(ApiError::response());
    }

    let sender = message
        .get("sender")
        .and_then(Value::as_object)
        .filter(|sender| sender.len() == 3)
        .ok_or_else(ApiError::response)?;
    let sender_id = sender
        .get("userId")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_room_id(sender_id).map_err(|_| ApiError::response())?;
    let _username = sender
        .get("username")
        .and_then(Value::as_str)
        .filter(|value| {
            (3..=24).contains(&value.len())
                && value
                    .bytes()
                    .all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit() || byte == b'_')
        })
        .ok_or_else(ApiError::response)?;
    let _display_name = sender
        .get("displayName")
        .and_then(Value::as_str)
        .filter(|value| !value.trim().is_empty() && value.chars().count() <= 50)
        .ok_or_else(ApiError::response)?;

    if let Some(reply_to) = message.get("replyTo") {
        validate_message_reply_preview(reply_to)?;
    } else {
        return Err(ApiError::response());
    }
    Ok(())
}

pub(crate) fn validate_message_attachments(value: &Value) -> Result<usize, ApiError> {
    let attachments = value
        .as_array()
        .filter(|attachments| attachments.len() <= 5)
        .ok_or_else(ApiError::response)?;
    let mut ids = HashSet::with_capacity(attachments.len());
    for attachment in attachments {
        let attachment = attachment
            .as_object()
            .filter(|attachment| attachment.len() == 4)
            .ok_or_else(ApiError::response)?;
        let id = attachment
            .get("id")
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?;
        validate_message_uuid(id).map_err(|_| ApiError::response())?;
        if !ids.insert(id.to_ascii_lowercase()) {
            return Err(ApiError::response());
        }

        let file_name = attachment
            .get("fileName")
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?;
        if file_name.is_empty()
            || file_name.chars().count() > 255
            || file_name.trim().is_empty()
            || matches!(file_name, "." | "..")
            || file_name
                .chars()
                .any(|character| character.is_control() || matches!(character, '/' | '\\'))
        {
            return Err(ApiError::response());
        }

        let media_type = attachment
            .get("mediaType")
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?;
        if !matches!(
            media_type,
            "image/png" | "image/jpeg" | "image/gif" | "image/webp" | "application/octet-stream"
        ) {
            return Err(ApiError::response());
        }
        if !attachment
            .get("sizeBytes")
            .and_then(Value::as_u64)
            .is_some_and(|size| (1..=4_194_304).contains(&size))
        {
            return Err(ApiError::response());
        }
    }
    Ok(ids.len())
}

fn validate_message_reply_preview(value: &Value) -> Result<(), ApiError> {
    if value.is_null() {
        return Ok(());
    }
    let preview = value
        .as_object()
        .filter(|preview| matches!(preview.len(), 4 | 5))
        .ok_or_else(ApiError::response)?;
    if (preview.len() == 5) != preview.contains_key("attachmentCount") {
        return Err(ApiError::response());
    }
    let id = preview
        .get("id")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_message_uuid(id).map_err(|_| ApiError::response())?;

    let _sequence = preview
        .get("sequence")
        .and_then(Value::as_u64)
        .filter(|sequence| *sequence > 0 && *sequence <= 9_007_199_254_740_991)
        .ok_or_else(ApiError::response)?;
    let _sender_display_name = preview
        .get("senderDisplayName")
        .and_then(Value::as_str)
        .filter(|value| !value.trim().is_empty() && value.chars().count() <= 50)
        .ok_or_else(ApiError::response)?;
    let excerpt = preview.get("excerpt").ok_or_else(ApiError::response)?;
    if preview
        .get("attachmentCount")
        .is_some_and(|count| !count.as_u64().is_some_and(|count| count <= 5))
    {
        return Err(ApiError::response());
    }
    if !excerpt.is_null()
        && excerpt
            .as_str()
            .filter(|value| !value.contains('\0') && value.chars().count() <= 160)
            .is_none()
    {
        return Err(ApiError::response());
    }
    Ok(())
}
