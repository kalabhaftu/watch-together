use reqwest::Method;
use serde_json::Value;
use std::collections::HashSet;
use tauri::State;

use crate::validation::{valid_utc_timestamp, validate_room_id};
use crate::{current_config, request_json, request_no_content, ApiError, DesktopApiState};

const MAX_ACTIVE_INVITES: usize = 50;

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_list_active_room_invites(
    room_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    let config = current_config(&state)?;
    let result = request_json(
        &config,
        Method::GET,
        &format!("rooms/{room_id}/invites/details"),
        None,
    )
    .await;
    let (response, has_guest_access) = match result {
        Ok(response) => (response, true),
        Err(error) if error.status == Some(404) => (
            request_json(
                &config,
                Method::GET,
                &format!("rooms/{room_id}/invites"),
                None,
            )
            .await?,
            false,
        ),
        Err(error) => return Err(error),
    };
    validate_active_invites(&response, has_guest_access)?;
    Ok(response)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_revoke_room_invite(
    room_id: String,
    invite_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    validate_room_id(&invite_id)
        .map_err(|_| ApiError::validation("Invitation identifier is invalid."))?;
    request_no_content(
        &current_config(&state)?,
        Method::DELETE,
        &format!("rooms/{room_id}/invites/{invite_id}"),
    )
    .await?;
    Ok(Value::Null)
}

fn validate_active_invites(value: &Value, has_guest_access: bool) -> Result<(), ApiError> {
    let response = value.as_object().ok_or_else(ApiError::response)?;
    let invites = response
        .get("invites")
        .and_then(Value::as_array)
        .ok_or_else(ApiError::response)?;
    if response.len() != 1 || invites.len() > MAX_ACTIVE_INVITES {
        return Err(ApiError::response());
    }

    let mut seen_ids = HashSet::with_capacity(invites.len());
    for invite in invites {
        let item = invite.as_object().ok_or_else(ApiError::response)?;
        let id = item
            .get("id")
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?;
        let created_at = item
            .get("createdAt")
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?;
        let expires_at = item
            .get("expiresAt")
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?;
        let max_uses = item
            .get("maxUses")
            .and_then(Value::as_u64)
            .ok_or_else(ApiError::response)?;
        let uses = item
            .get("uses")
            .and_then(Value::as_u64)
            .ok_or_else(ApiError::response)?;
        if item.len() != if has_guest_access { 6 } else { 5 }
            || (has_guest_access && !item.get("allowGuests").is_some_and(Value::is_boolean))
            || validate_room_id(id).is_err()
            || !seen_ids.insert(id.to_ascii_lowercase())
            || !valid_utc_timestamp(created_at)
            || !valid_utc_timestamp(expires_at)
            || !(1..=50).contains(&max_uses)
            || uses > max_uses
        {
            return Err(ApiError::response());
        }
    }
    Ok(())
}
