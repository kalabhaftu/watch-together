use reqwest::Method;
use serde_json::{Map, Value};
use tauri::State;

use crate::validation::validate_notification_id;
use crate::{current_config, request_json, valid_utc_timestamp, ApiError, DesktopApiState};

const MAX_PAGES: u16 = 100;
const PAGE_SIZE: usize = 20;
const MAX_SAFE_COUNT: u64 = 9_007_199_254_740_991;
const MAX_ITEM_UNREAD_COUNT: u64 = i32::MAX as u64;

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_list_notifications(
    page: u16,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    if !(1..=MAX_PAGES).contains(&page) {
        return Err(ApiError::validation(
            "Notification page must be between 1 and 100.",
        ));
    }
    let result = request_json(
        &current_config(&state)?,
        Method::GET,
        &format!("notifications?page={page}&includeCalls=1&includeMedia=1&includeSecurity=1"),
        None,
    )
    .await?;
    validate_notification_page(result, page)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_mark_notification_read(
    notification_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    let notification_id = validate_notification_id(&notification_id)?;
    let result = request_json(
        &current_config(&state)?,
        Method::POST,
        &format!("notifications/{notification_id}/read"),
        None,
    )
    .await?;
    validate_notification_response(result)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_mark_all_notifications_read(
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    let result = request_json(
        &current_config(&state)?,
        Method::POST,
        "notifications/read-all?includeCalls=1&includeMedia=1&includeSecurity=1",
        None,
    )
    .await?;
    validate_updated_count(result)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_get_notification_preferences(
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    let result = request_json(
        &current_config(&state)?,
        Method::GET,
        "notifications/preferences",
        None,
    )
    .await?;
    validate_preferences(result)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_update_notification_preferences(
    friend_requests: Option<bool>,
    direct_messages: Option<bool>,
    room_mentions: Option<bool>,
    room_invitations: Option<bool>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    let mut body = Map::new();
    if let Some(enabled) = friend_requests {
        body.insert("friendRequests".to_owned(), Value::Bool(enabled));
    }
    if let Some(enabled) = direct_messages {
        body.insert("directMessages".to_owned(), Value::Bool(enabled));
    }
    if let Some(enabled) = room_mentions {
        body.insert("roomMentions".to_owned(), Value::Bool(enabled));
    }
    if let Some(enabled) = room_invitations {
        body.insert("roomInvitations".to_owned(), Value::Bool(enabled));
    }
    if body.is_empty() {
        return Err(ApiError::validation(
            "At least one notification preference must be provided.",
        ));
    }
    let result = request_json(
        &current_config(&state)?,
        Method::PATCH,
        "notifications/preferences",
        Some(Value::Object(body)),
    )
    .await?;
    validate_preferences(result)
}

fn validate_notification_page(value: Value, requested_page: u16) -> Result<Value, ApiError> {
    let response = value.as_object().ok_or_else(ApiError::response)?;
    if response.len() != 4
        || response.get("page").and_then(Value::as_u64) != Some(u64::from(requested_page))
        || response
            .get("totalPages")
            .and_then(Value::as_u64)
            .is_none_or(|pages| pages > u64::from(MAX_PAGES))
        || response
            .get("unreadCount")
            .and_then(Value::as_u64)
            .is_none_or(|count| count > MAX_SAFE_COUNT)
    {
        return Err(ApiError::response());
    }
    let items = response
        .get("items")
        .and_then(Value::as_array)
        .filter(|items| items.len() <= PAGE_SIZE)
        .ok_or_else(ApiError::response)?;
    for item in items {
        validate_notification_item(item)?;
    }
    Ok(value)
}

fn validate_notification_response(value: Value) -> Result<Value, ApiError> {
    let response = value.as_object().ok_or_else(ApiError::response)?;
    if response.len() != 1 {
        return Err(ApiError::response());
    }
    validate_notification_item(
        response
            .get("notification")
            .ok_or_else(ApiError::response)?,
    )?;
    Ok(value)
}

fn validate_notification_item(value: &Value) -> Result<(), ApiError> {
    let item = value.as_object().ok_or_else(ApiError::response)?;
    if item.len() != 9
        || !matches!(
            item.get("kind").and_then(Value::as_str),
            Some(
                "friend_request"
                    | "direct_message"
                    | "room_mention"
                    | "room_invitation"
                    | "missed_call"
                    | "media_processing_complete"
                    | "account_password_changed"
                    | "account_email_changed"
            )
        )
        || item
            .get("unreadCount")
            .and_then(Value::as_u64)
            .is_none_or(|count| count > MAX_ITEM_UNREAD_COUNT)
    {
        return Err(ApiError::response());
    }
    for field in ["id", "resourceId"] {
        validate_notification_id(
            item.get(field)
                .and_then(Value::as_str)
                .ok_or_else(ApiError::response)?,
        )
        .map_err(|_| ApiError::response())?;
    }
    for field in ["createdAt", "updatedAt"] {
        if !item
            .get(field)
            .and_then(Value::as_str)
            .is_some_and(valid_utc_timestamp)
        {
            return Err(ApiError::response());
        }
    }
    let read_at = item.get("readAt").ok_or_else(ApiError::response)?;
    if !read_at.is_null() && !read_at.as_str().is_some_and(valid_utc_timestamp) {
        return Err(ApiError::response());
    }
    let actor = item.get("actor").ok_or_else(ApiError::response)?;
    if !actor.is_null() {
        validate_actor(actor)?;
    }
    let resource_name = item.get("resourceName").ok_or_else(ApiError::response)?;
    if !resource_name.is_null()
        && !resource_name.as_str().is_some_and(|name| {
            !name.trim().is_empty()
                && name.trim() == name
                && name.chars().count() <= 80
                && !name.chars().any(char::is_control)
        })
    {
        return Err(ApiError::response());
    }
    Ok(())
}

fn validate_actor(value: &Value) -> Result<(), ApiError> {
    let actor = value.as_object().ok_or_else(ApiError::response)?;
    if actor.len() != 3 {
        return Err(ApiError::response());
    }
    validate_notification_id(
        actor
            .get("id")
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?,
    )
    .map_err(|_| ApiError::response())?;
    let username = actor
        .get("username")
        .and_then(Value::as_str)
        .filter(|username| {
            (3..=24).contains(&username.len())
                && username
                    .bytes()
                    .all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit() || byte == b'_')
        })
        .ok_or_else(ApiError::response)?;
    let _username = username;
    if !actor
        .get("displayName")
        .and_then(Value::as_str)
        .is_some_and(|name| {
            !name.trim().is_empty()
                && name.trim() == name
                && name.chars().count() <= 50
                && !name.chars().any(char::is_control)
        })
    {
        return Err(ApiError::response());
    }
    Ok(())
}

fn validate_updated_count(value: Value) -> Result<Value, ApiError> {
    let response = value.as_object().ok_or_else(ApiError::response)?;
    if response.len() != 1
        || response
            .get("updatedCount")
            .and_then(Value::as_u64)
            .is_none_or(|count| count > MAX_SAFE_COUNT)
    {
        return Err(ApiError::response());
    }
    Ok(value)
}

fn validate_preferences(value: Value) -> Result<Value, ApiError> {
    let response = value.as_object().ok_or_else(ApiError::response)?;
    if response.len() != 1 {
        return Err(ApiError::response());
    }
    let preferences = response
        .get("preferences")
        .and_then(Value::as_object)
        .filter(|preferences| preferences.len() == 4)
        .ok_or_else(ApiError::response)?;
    if preferences
        .get("friendRequests")
        .and_then(Value::as_bool)
        .is_none()
        || preferences
            .get("directMessages")
            .and_then(Value::as_bool)
            .is_none()
        || preferences
            .get("roomMentions")
            .and_then(Value::as_bool)
            .is_none()
        || preferences
            .get("roomInvitations")
            .and_then(Value::as_bool)
            .is_none()
    {
        return Err(ApiError::response());
    }
    Ok(value)
}
