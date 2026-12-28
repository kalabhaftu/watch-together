use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use crate::room_capacity::{MAX_ROOM_MEMBERS, MIN_ROOM_MEMBERS};
use crate::validation::validate_room_id;
use crate::{current_config, request_json, valid_utc_timestamp, ApiError, DesktopApiState};
#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_transfer_room_ownership(
    room_id: String,
    user_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    validate_user_id(&user_id)?;

    let result = request_json(
        &current_config(&state)?,
        Method::PATCH,
        &format!("rooms/{room_id}/owner"),
        Some(json!({ "userId": user_id })),
    )
    .await?;
    validate_transfer_response(&result, &room_id, &user_id)?;
    Ok(result)
}

fn validate_transfer_response(
    value: &Value,
    expected_room_id: &str,
    expected_owner_id: &str,
) -> Result<(), ApiError> {
    let response = value.as_object().ok_or_else(ApiError::response)?;
    let room = value
        .get("room")
        .and_then(Value::as_object)
        .ok_or_else(ApiError::response)?;
    let id = room
        .get("id")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    let owner_id = room
        .get("ownerId")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    let name = room
        .get("name")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    let created_at = room
        .get("createdAt")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    let member_count = room
        .get("memberCount")
        .and_then(Value::as_u64)
        .ok_or_else(ApiError::response)?;
    let max_members = room
        .get("maxMembers")
        .and_then(Value::as_u64)
        .ok_or_else(ApiError::response)?;
    let role = room
        .get("role")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    let _password_protected = room
        .get("passwordProtected")
        .and_then(Value::as_bool)
        .ok_or_else(ApiError::response)?;

    if response.len() != 1
        || room.len() != 8
        || !id.eq_ignore_ascii_case(expected_room_id)
        || !owner_id.eq_ignore_ascii_case(expected_owner_id)
        || name.trim().is_empty()
        || name.chars().count() > 80
        || name.chars().any(char::is_control)
        || !valid_utc_timestamp(created_at)
        || !(1..=MAX_ROOM_MEMBERS).contains(&member_count)
        || !(MIN_ROOM_MEMBERS..=MAX_ROOM_MEMBERS).contains(&max_members)
        || member_count > max_members
        || role != "member"
    {
        return Err(ApiError::response());
    }
    Ok(())
}

fn validate_user_id(value: &str) -> Result<(), ApiError> {
    let bytes = value.as_bytes();
    if bytes.len() != 36
        || !bytes.iter().enumerate().all(|(index, byte)| match index {
            8 | 13 | 18 | 23 => *byte == b'-',
            _ => byte.is_ascii_hexdigit(),
        })
    {
        return Err(ApiError::validation("Member identifier is invalid."));
    }
    Ok(())
}
