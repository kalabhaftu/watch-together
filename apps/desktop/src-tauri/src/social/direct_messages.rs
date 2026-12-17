use super::direct_message_validation::{
    validate_conversation_list, validate_conversation_response, validate_direct_message,
    validate_direct_message_changes, validate_direct_message_page, validate_mutated_direct_message,
};

use crate::message_attachments::{
    normalize_message_attachment_ids, read_response_message_attachment_ids,
};
use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use crate::validation::{validate_message_content, validate_message_cursor, validate_room_id};
use crate::{current_config, request_json, request_no_content, ApiError, DesktopApiState};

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
    reply_to_message_id: Option<String>,
    attachment_ids: Option<Vec<String>>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&conversation_id)?;
    let attachment_ids = normalize_message_attachment_ids(attachment_ids)?;
    if !content.is_empty() || attachment_ids.is_empty() {
        validate_message_content(&content)?;
    }
    validate_room_id(&client_message_id)?;
    validate_room_id(&expected_account_id)?;
    if let Some(message_id) = &reply_to_message_id {
        validate_room_id(message_id)?;
    }
    let mut payload = json!({
        "content": &content,
        "clientMessageId": &client_message_id,
        "expectedAccountId": &expected_account_id,
    });
    if let Some(message_id) = &reply_to_message_id {
        payload["replyToMessageId"] = json!(message_id);
    }
    if !attachment_ids.is_empty() {
        payload["attachmentIds"] = json!(&attachment_ids);
    }
    let result = request_json(
        &current_config(&state)?,
        Method::POST,
        &format!("direct-messages/conversations/{conversation_id}/messages"),
        Some(payload),
    )
    .await?;
    let object = result.as_object().ok_or_else(ApiError::response)?;
    if object.len() != 1 {
        return Err(ApiError::response());
    }
    let message = object.get("message").ok_or_else(ApiError::response)?;
    validate_direct_message(message, &conversation_id)?;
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
    if !sender_id.eq_ignore_ascii_case(&expected_account_id)
        || returned_content != Some(content.as_str())
        || !reply_to_matches
        || returned_attachment_ids != attachment_ids
    {
        return Err(ApiError::response());
    }
    Ok(result)
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_edit_direct_message(
    conversation_id: String,
    message_id: String,
    content: String,
    expected_account_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&conversation_id)?;
    validate_room_id(&message_id)?;
    validate_room_id(&expected_account_id)?;
    validate_message_content(&content)?;
    let result = request_json(
        &current_config(&state)?,
        Method::PATCH,
        &format!("direct-messages/conversations/{conversation_id}/messages/{message_id}"),
        Some(json!({ "content": content, "expectedAccountId": expected_account_id })),
    )
    .await?;
    validate_mutated_direct_message(result, &conversation_id, &message_id, &expected_account_id)
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_delete_direct_message(
    conversation_id: String,
    message_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<(), ApiError> {
    validate_room_id(&conversation_id)?;
    validate_room_id(&message_id)?;
    request_no_content(
        &current_config(&state)?,
        Method::DELETE,
        &format!("direct-messages/conversations/{conversation_id}/messages/{message_id}"),
    )
    .await
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_direct_message_changes(
    conversation_id: String,
    message_ids: Vec<String>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&conversation_id)?;
    if message_ids.is_empty() || message_ids.len() > 50 {
        return Err(ApiError::validation(
            "Refresh between 1 and 50 direct-message identifiers at a time.",
        ));
    }
    let mut normalized_ids = Vec::with_capacity(message_ids.len());
    for message_id in &message_ids {
        validate_room_id(message_id)?;
        let normalized = message_id.to_ascii_lowercase();
        if normalized_ids.contains(&normalized) {
            return Err(ApiError::validation(
                "Direct-message identifiers must be unique.",
            ));
        }
        normalized_ids.push(normalized);
    }
    let path = format!(
        "direct-messages/conversations/{conversation_id}/messages/changes?ids={}",
        normalized_ids.join(",")
    );
    let result = request_json(&current_config(&state)?, Method::GET, &path, None).await?;
    validate_direct_message_changes(result, &conversation_id, &normalized_ids)
}
