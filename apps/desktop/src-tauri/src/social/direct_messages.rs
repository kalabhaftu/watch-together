use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use super::validate_profile_summary;
use crate::validation::{validate_message_content, validate_message_cursor, validate_room_id};
use crate::{current_config, request_json, valid_utc_timestamp, ApiError, DesktopApiState};

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_list_direct_conversations(
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    let result = request_json(
        &current_config(&state)?,
        Method::GET,
        "direct-messages/conversations",
        None,
    )
    .await?;
    validate_conversation_list(result)
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_open_direct_conversation(
    user_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&user_id)?;
    let result = request_json(
        &current_config(&state)?,
        Method::POST,
        "direct-messages/conversations",
        Some(json!({ "userId": user_id })),
    )
    .await?;
    validate_conversation_response(result)
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_direct_message_page(
    conversation_id: String,
    limit: u32,
    cursor: Option<String>,
    after: Option<String>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&conversation_id)?;
    if !(1..=50).contains(&limit) {
        return Err(ApiError::validation(
            "Message page size must be from 1 to 50.",
        ));
    }
    if cursor.is_some() && after.is_some() {
        return Err(ApiError::validation(
            "Use either a history cursor or a message update cursor, not both.",
        ));
    }
    let mut path =
        format!("direct-messages/conversations/{conversation_id}/messages?limit={limit}");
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
    validate_direct_message_page(result, &conversation_id)
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_post_direct_message(
    conversation_id: String,
    content: String,
    client_message_id: String,
    expected_account_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&conversation_id)?;
    validate_message_content(&content)?;
    validate_room_id(&client_message_id)?;
    validate_room_id(&expected_account_id)?;
    let result = request_json(
        &current_config(&state)?,
        Method::POST,
        &format!("direct-messages/conversations/{conversation_id}/messages"),
        Some(json!({
            "content": content,
            "clientMessageId": client_message_id,
            "expectedAccountId": expected_account_id,
        })),
    )
    .await?;
    let object = result.as_object().ok_or_else(ApiError::response)?;
    if object.len() != 1 {
        return Err(ApiError::response());
    }
    let message = object.get("message").ok_or_else(ApiError::response)?;
    validate_direct_message(message, &conversation_id)?;
    Ok(result)
}

fn validate_conversation_list(value: Value) -> Result<Value, ApiError> {
    let object = value.as_object().ok_or_else(ApiError::response)?;
    if object.len() != 1 {
        return Err(ApiError::response());
    }
    let conversations = object
        .get("conversations")
        .and_then(Value::as_array)
        .filter(|conversations| conversations.len() <= 200)
        .ok_or_else(ApiError::response)?;
    for conversation in conversations {
        validate_conversation(conversation)?;
    }
    Ok(value)
}

fn validate_conversation_response(value: Value) -> Result<Value, ApiError> {
    let object = value.as_object().ok_or_else(ApiError::response)?;
    if object.len() != 1 {
        return Err(ApiError::response());
    }
    validate_conversation(object.get("conversation").ok_or_else(ApiError::response)?)?;
    Ok(value)
}

fn validate_conversation(value: &Value) -> Result<(), ApiError> {
    let conversation = value.as_object().ok_or_else(ApiError::response)?;
    if conversation.len() != 4 {
        return Err(ApiError::response());
    }
    let id = conversation
        .get("id")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_room_id(id).map_err(|_| ApiError::response())?;
    validate_direct_message_peer(conversation.get("peer").ok_or_else(ApiError::response)?)?;
    if !conversation
        .get("unreadCount")
        .and_then(Value::as_u64)
        .is_some_and(|count| count <= i32::MAX as u64)
    {
        return Err(ApiError::response());
    }
    let last_message = conversation
        .get("lastMessage")
        .ok_or_else(ApiError::response)?;
    if !last_message.is_null() {
        validate_last_direct_message(last_message)?;
    }
    Ok(())
}

fn validate_direct_message_peer(value: &Value) -> Result<(), ApiError> {
    let peer = value
        .as_object()
        .filter(|peer| peer.len() == 4)
        .ok_or_else(ApiError::response)?;
    if !peer.get("isDeleted").and_then(Value::as_bool).is_some() {
        return Err(ApiError::response());
    }
    validate_profile_summary(&json!({
        "id": peer.get("id").cloned().ok_or_else(ApiError::response)?,
        "username": peer.get("username").cloned().ok_or_else(ApiError::response)?,
        "displayName": peer.get("displayName").cloned().ok_or_else(ApiError::response)?,
    }))
}

fn validate_last_direct_message(value: &Value) -> Result<(), ApiError> {
    let message = value.as_object().ok_or_else(ApiError::response)?;
    if message.len() != 7 {
        return Err(ApiError::response());
    }
    let id = message
        .get("id")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_room_id(id).map_err(|_| ApiError::response())?;
    let sender_id = message
        .get("senderId")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_room_id(sender_id).map_err(|_| ApiError::response())?;
    let content = message
        .get("content")
        .and_then(Value::as_str)
        .filter(|content| {
            !content.contains('\0') && content.chars().count() <= 240 && content.len() <= 960
        })
        .ok_or_else(ApiError::response)?;
    let edited_at = message.get("editedAt").ok_or_else(ApiError::response)?;
    let deleted_at = message.get("deletedAt").ok_or_else(ApiError::response)?;
    let content_invalid = if deleted_at.is_null() {
        content.is_empty()
    } else {
        !content.is_empty()
    };
    if !(edited_at.is_null() || edited_at.as_str().is_some_and(valid_utc_timestamp))
        || !(deleted_at.is_null() || deleted_at.as_str().is_some_and(valid_utc_timestamp))
        || content_invalid
    {
        return Err(ApiError::response());
    }
    if !message
        .get("createdAt")
        .and_then(Value::as_str)
        .is_some_and(valid_utc_timestamp)
        || !message
            .get("sequence")
            .and_then(Value::as_u64)
            .is_some_and(|sequence| sequence > 0 && sequence <= 9_007_199_254_740_991)
    {
        return Err(ApiError::response());
    }
    Ok(())
}

fn validate_direct_message_page(value: Value, conversation_id: &str) -> Result<Value, ApiError> {
    let object = value.as_object().ok_or_else(ApiError::response)?;
    if object.len() != 3 {
        return Err(ApiError::response());
    }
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
        validate_direct_message(message, conversation_id)?;
    }
    Ok(value)
}

fn validate_direct_message(value: &Value, expected_conversation_id: &str) -> Result<(), ApiError> {
    let message = value.as_object().ok_or_else(ApiError::response)?;
    if message.len() != 8 {
        return Err(ApiError::response());
    }
    let id = message
        .get("id")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_room_id(id).map_err(|_| ApiError::response())?;
    let conversation_id = message
        .get("conversationId")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    if !conversation_id.eq_ignore_ascii_case(expected_conversation_id) {
        return Err(ApiError::response());
    }
    validate_room_id(conversation_id).map_err(|_| ApiError::response())?;
    if !message
        .get("sequence")
        .and_then(Value::as_u64)
        .is_some_and(|sequence| sequence > 0 && sequence <= 9_007_199_254_740_991)
        || !message
            .get("createdAt")
            .and_then(Value::as_str)
            .is_some_and(valid_utc_timestamp)
    {
        return Err(ApiError::response());
    }
    let content = message
        .get("content")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    let edited_at = message.get("editedAt").ok_or_else(ApiError::response)?;
    let deleted_at = message.get("deletedAt").ok_or_else(ApiError::response)?;
    if !(edited_at.is_null() || edited_at.as_str().is_some_and(valid_utc_timestamp))
        || !(deleted_at.is_null() || deleted_at.as_str().is_some_and(valid_utc_timestamp))
    {
        return Err(ApiError::response());
    }
    if deleted_at.is_null() {
        validate_message_content(content).map_err(|_| ApiError::response())?;
    } else if !content.is_empty() {
        return Err(ApiError::response());
    }
    let sender = message
        .get("sender")
        .and_then(Value::as_object)
        .filter(|sender| sender.len() == 3)
        .ok_or_else(ApiError::response)?;
    let user_id = sender
        .get("userId")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_room_id(user_id).map_err(|_| ApiError::response())?;
    validate_profile_summary(&json!({
        "id": user_id,
        "username": sender.get("username").and_then(Value::as_str).ok_or_else(ApiError::response)?,
        "displayName": sender.get("displayName").and_then(Value::as_str).ok_or_else(ApiError::response)?,
    }))?;
    Ok(())
}
