use reqwest::Method;
use serde_json::Value;
use tauri::State;

use crate::validation::{validate_notification_id, validate_room_id};
use crate::{current_config, request_json, valid_utc_timestamp, ApiError, DesktopApiState};

const MAX_INVITATIONS: usize = 100;

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_list_room_invitations(
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    let response = request_json(
        &current_config(&state)?,
        Method::GET,
        "room-invitations",
        None,
    )
    .await?;
    validate_invitation_list(response)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_accept_room_invitation(
    invitation_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    let invitation_id = validate_notification_id(&invitation_id)?;
    let response = request_json(
        &current_config(&state)?,
        Method::POST,
        &format!("room-invitations/{invitation_id}/accept"),
        None,
    )
    .await?;
    validate_accepted_room(response)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_decline_room_invitation(
    invitation_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    let invitation_id = validate_notification_id(&invitation_id)?;
    let response = request_json(
        &current_config(&state)?,
        Method::POST,
        &format!("room-invitations/{invitation_id}/decline"),
        None,
    )
    .await?;
    validate_declined_invitation(response)
}

fn validate_invitation_list(value: Value) -> Result<Value, ApiError> {
    let response = value.as_object().ok_or_else(ApiError::response)?;
    if response.len() != 1 {
        return Err(ApiError::response());
    }
    let invitations = response
        .get("invitations")
        .and_then(Value::as_array)
        .filter(|invitations| invitations.len() <= MAX_INVITATIONS)
        .ok_or_else(ApiError::response)?;
    for invitation in invitations {
        validate_invitation(invitation)?;
    }
    Ok(value)
}

fn validate_invitation(value: &Value) -> Result<(), ApiError> {
    let invitation = value.as_object().ok_or_else(ApiError::response)?;
    if invitation.len() != 7
        || invitation
            .get("roomLocked")
            .and_then(Value::as_bool)
            .is_none()
    {
        return Err(ApiError::response());
    }
    for field in ["id", "roomId"] {
        validate_room_id(
            invitation
                .get(field)
                .and_then(Value::as_str)
                .ok_or_else(ApiError::response)?,
        )
        .map_err(|_| ApiError::response())?;
    }
    let room_name = invitation
        .get("roomName")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    if room_name.trim().is_empty()
        || room_name.trim() != room_name
        || room_name.chars().count() > 80
        || room_name.chars().any(char::is_control)
    {
        return Err(ApiError::response());
    }
    let inviter = invitation.get("inviter").ok_or_else(ApiError::response)?;
    validate_actor(inviter)?;
    for field in ["createdAt", "expiresAt"] {
        if !invitation
            .get(field)
            .and_then(Value::as_str)
            .is_some_and(valid_utc_timestamp)
        {
            return Err(ApiError::response());
        }
    }
    Ok(())
}

fn validate_actor(value: &Value) -> Result<(), ApiError> {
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
        .filter(|username| {
            (3..=24).contains(&username.len())
                && username
                    .bytes()
                    .all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit() || byte == b'_')
        })
        .ok_or_else(ApiError::response)?;
    let _username = username;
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

fn validate_accepted_room(value: Value) -> Result<Value, ApiError> {
    let response = value.as_object().ok_or_else(ApiError::response)?;
    if response.len() != 1 {
        return Err(ApiError::response());
    }
    let room = response
        .get("room")
        .and_then(Value::as_object)
        .ok_or_else(ApiError::response)?;
    if room.len() != 7
        || !matches!(
            room.get("role").and_then(Value::as_str),
            Some("owner" | "member")
        )
        || room
            .get("memberCount")
            .and_then(Value::as_u64)
            .is_none_or(|count| count == 0 || count > 100)
        || room
            .get("maxMembers")
            .and_then(Value::as_u64)
            .is_none_or(|limit| !(2..=50).contains(&limit))
        || room.get("memberCount").and_then(Value::as_u64)
            > room.get("maxMembers").and_then(Value::as_u64)
        || !room
            .get("createdAt")
            .and_then(Value::as_str)
            .is_some_and(valid_utc_timestamp)
    {
        return Err(ApiError::response());
    }
    for field in ["id", "ownerId"] {
        validate_room_id(
            room.get(field)
                .and_then(Value::as_str)
                .ok_or_else(ApiError::response)?,
        )
        .map_err(|_| ApiError::response())?;
    }
    let name = room
        .get("name")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    if name.trim().is_empty()
        || name.trim() != name
        || name.chars().count() > 80
        || name.chars().any(char::is_control)
    {
        return Err(ApiError::response());
    }
    Ok(value)
}

fn validate_declined_invitation(value: Value) -> Result<Value, ApiError> {
    let response = value.as_object().ok_or_else(ApiError::response)?;
    if response.len() != 1 || response.get("updated") != Some(&Value::Bool(true)) {
        return Err(ApiError::response());
    }
    Ok(value)
}
