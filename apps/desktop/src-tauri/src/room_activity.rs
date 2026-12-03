use std::collections::HashSet;

use reqwest::Method;
use serde_json::Value;
use tauri::State;

use crate::validation::validate_room_id;
use crate::{current_config, request_json, valid_utc_timestamp, ApiError, DesktopApiState};

const DEFAULT_PAGE_SIZE: u32 = 30;
const MAX_PAGE_SIZE: u32 = 50;
const MAX_ACTIVITY_CURSOR_LENGTH: usize = 256;

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_list_room_activity(
    room_id: String,
    limit: Option<u32>,
    before: Option<String>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    let limit = limit.unwrap_or(DEFAULT_PAGE_SIZE);
    if !(1..=MAX_PAGE_SIZE).contains(&limit) {
        return Err(ApiError::validation(
            "Room activity page size must be from 1 to 50.",
        ));
    }

    let mut path = format!("rooms/{room_id}/activity?limit={limit}");
    if let Some(cursor) = before {
        validate_activity_cursor(&cursor)?;
        path.push_str("&before=");
        path.push_str(&cursor);
    }

    let response = request_json(&current_config(&state)?, Method::GET, &path, None).await?;
    validate_activity_page(response, limit)
}

fn validate_activity_page(value: Value, maximum_events: u32) -> Result<Value, ApiError> {
    let page = value.as_object().ok_or_else(ApiError::response)?;
    if page.len() != 2 {
        return Err(ApiError::response());
    }

    let events = page
        .get("events")
        .and_then(Value::as_array)
        .filter(|events| events.len() <= maximum_events as usize)
        .ok_or_else(ApiError::response)?;
    let mut ids = HashSet::with_capacity(events.len());
    for event in events {
        validate_activity_event(event)?;
        let id = event
            .get("id")
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?;
        if !ids.insert(id) {
            return Err(ApiError::response());
        }
    }

    match page.get("nextCursor") {
        Some(Value::Null) => {}
        Some(Value::String(cursor)) => {
            validate_activity_cursor(cursor).map_err(|_| ApiError::response())?
        }
        _ => return Err(ApiError::response()),
    }
    Ok(value)
}

fn validate_activity_event(value: &Value) -> Result<(), ApiError> {
    let event = value.as_object().ok_or_else(ApiError::response)?;
    if event.len() != 5 {
        return Err(ApiError::response());
    }

    validate_room_id(
        event
            .get("id")
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?,
    )
    .map_err(|_| ApiError::response())?;

    let event_type = event
        .get("type")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    if !matches!(
        event_type,
        "room_created"
            | "member_joined"
            | "member_left"
            | "member_removed"
            | "member_banned"
            | "member_unbanned"
            | "room_details_updated"
            | "targeted_invite_created"
            | "invite_created"
            | "invite_revoked"
            | "room_locked"
            | "room_unlocked"
            | "capacity_changed"
            | "ownership_transferred"
            | "password_set"
            | "password_changed"
            | "password_removed"
    ) {
        return Err(ApiError::response());
    }

    if !event
        .get("createdAt")
        .and_then(Value::as_str)
        .is_some_and(valid_utc_timestamp)
    {
        return Err(ApiError::response());
    }
    for field in ["actor", "subject"] {
        let value = event.get(field).ok_or_else(ApiError::response)?;
        if !value.is_null() {
            validate_activity_actor(value)?;
        }
    }
    Ok(())
}

fn validate_activity_actor(value: &Value) -> Result<(), ApiError> {
    let actor = value.as_object().ok_or_else(ApiError::response)?;
    if actor.len() != 3 {
        return Err(ApiError::response());
    }
    validate_room_id(
        actor
            .get("id")
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?,
    )
    .map_err(|_| ApiError::response())?;

    let username = actor
        .get("username")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    if !(3..=24).contains(&username.len())
        || !username
            .bytes()
            .all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit() || byte == b'_')
    {
        return Err(ApiError::response());
    }

    let display_name = actor
        .get("displayName")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    if display_name.trim().is_empty()
        || display_name.trim() != display_name
        || display_name.chars().count() > 50
        || display_name.chars().any(char::is_control)
    {
        return Err(ApiError::response());
    }
    Ok(())
}

fn validate_activity_cursor(value: &str) -> Result<(), ApiError> {
    if value.is_empty()
        || value.len() > MAX_ACTIVITY_CURSOR_LENGTH
        || !value
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'_' || byte == b'-')
    {
        return Err(ApiError::validation("Room activity cursor is invalid."));
    }
    Ok(())
}
