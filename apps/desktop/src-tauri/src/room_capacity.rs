use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use crate::validation::validate_room_id;
use crate::{current_config, request_json, ApiError, DesktopApiState};

pub(crate) const MIN_ROOM_MEMBERS: u64 = 2;
pub(crate) const MAX_ROOM_MEMBERS: u64 = 150;

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_set_room_capacity(
    room_id: String,
    max_members: u64,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    if !(MIN_ROOM_MEMBERS..=MAX_ROOM_MEMBERS).contains(&max_members) {
        return Err(ApiError::validation(
            "Room capacity must be between 2 and 150 members.",
        ));
    }

    let result = request_json(
        &current_config(&state)?,
        Method::PATCH,
        &format!("rooms/{room_id}/capacity"),
        Some(json!({ "maxMembers": max_members })),
    )
    .await?;

    let room = result
        .get("room")
        .and_then(Value::as_object)
        .ok_or_else(ApiError::response)?;
    let id = room
        .get("id")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    let updated_capacity = room
        .get("maxMembers")
        .and_then(Value::as_u64)
        .ok_or_else(ApiError::response)?;
    if room.len() != 2
        || result
            .as_object()
            .map_or(true, |response| response.len() != 1)
        || !id.eq_ignore_ascii_case(&room_id)
        || updated_capacity != max_members
    {
        return Err(ApiError::response());
    }

    Ok(result)
}
