use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use crate::room_capacity::{MAX_ROOM_MEMBERS, MIN_ROOM_MEMBERS};
use crate::validation::validate_room_id;
use crate::{current_config, request_json, valid_utc_timestamp, ApiError, DesktopApiState};

const MAX_ROOM_SUMMARIES: usize = 500;

pub(crate) fn validate_room_list(value: &Value) -> Result<(), ApiError> {
    let response = value.as_object().ok_or_else(ApiError::response)?;
    let rooms = response
        .get("rooms")
        .and_then(Value::as_array)
        .filter(|rooms| rooms.len() <= MAX_ROOM_SUMMARIES)
        .ok_or_else(ApiError::response)?;
    if response.len() != 1 {
        return Err(ApiError::response());
    }
    for room in rooms {
        validate_room_summary(room, None, None)?;
    }
    Ok(())
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_set_room_favorite(
    room_id: String,
    favorite: bool,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    let result = request_json(
        &current_config(&state)?,
        Method::PATCH,
        &format!("rooms/{room_id}/favorite"),
        Some(json!({ "favorite": favorite })),
    )
    .await?;

    let response = result.as_object().ok_or_else(ApiError::response)?;
    if response.len() != 1 {
        return Err(ApiError::response());
    }
    validate_room_summary(
        response.get("room").ok_or_else(ApiError::response)?,
        Some(&room_id),
        Some(favorite),
    )?;
    Ok(result)
}

fn validate_room_summary(
    value: &Value,
    expected_room_id: Option<&str>,
    expected_favorite: Option<bool>,
) -> Result<(), ApiError> {
    let room = value.as_object().ok_or_else(ApiError::response)?;
    if room.len() != 9 {
        return Err(ApiError::response());
    }

    let id = room
        .get("id")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_room_id(id).map_err(|_| ApiError::response())?;
    if expected_room_id.is_some_and(|expected| !id.eq_ignore_ascii_case(expected)) {
        return Err(ApiError::response());
    }

    let name = room
        .get("name")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    if name.trim() != name
        || name.is_empty()
        || name.chars().count() > 80
        || name.len() > 320
        || name.chars().any(char::is_control)
    {
        return Err(ApiError::response());
    }

    let owner_id = room
        .get("ownerId")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_room_id(owner_id).map_err(|_| ApiError::response())?;
    if !room
        .get("createdAt")
        .and_then(Value::as_str)
        .is_some_and(valid_utc_timestamp)
    {
        return Err(ApiError::response());
    }

    let member_count = room
        .get("memberCount")
        .and_then(Value::as_u64)
        .filter(|count| (1..=MAX_ROOM_MEMBERS).contains(count))
        .ok_or_else(ApiError::response)?;
    let max_members = room
        .get("maxMembers")
        .and_then(Value::as_u64)
        .filter(|limit| (MIN_ROOM_MEMBERS..=MAX_ROOM_MEMBERS).contains(limit))
        .ok_or_else(ApiError::response)?;
    if member_count > max_members
        || room
            .get("passwordProtected")
            .and_then(Value::as_bool)
            .is_none()
    {
        return Err(ApiError::response());
    }
    let is_favorite = room
        .get("isFavorite")
        .and_then(Value::as_bool)
        .ok_or_else(ApiError::response)?;
    if expected_favorite.is_some_and(|expected| expected != is_favorite) {
        return Err(ApiError::response());
    }
    if !matches!(
        room.get("role").and_then(Value::as_str),
        Some("owner" | "member")
    ) {
        return Err(ApiError::response());
    }
    Ok(())
}
