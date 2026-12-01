use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use crate::validation::validate_room_id;
use crate::{current_config, request_json, ApiError, DesktopApiState};

pub(crate) fn room_locked_state(
    value: &Value,
    expected_room_id: &str,
    expected_locked: Option<bool>,
) -> Result<bool, ApiError> {
    let room = value
        .get("room")
        .and_then(Value::as_object)
        .ok_or_else(ApiError::response)?;
    let id = room
        .get("id")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    let locked = room
        .get("locked")
        .and_then(Value::as_bool)
        .ok_or_else(ApiError::response)?;
    if !id.eq_ignore_ascii_case(expected_room_id)
        || expected_locked.is_some_and(|expected| expected != locked)
    {
        return Err(ApiError::response());
    }
    Ok(locked)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_set_room_locked(
    room_id: String,
    locked: bool,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    let result = request_json(
        &current_config(&state)?,
        Method::PATCH,
        &format!("rooms/{room_id}/lock"),
        Some(json!({ "locked": locked })),
    )
    .await?;

    room_locked_state(&result, &room_id, Some(locked))?;

    Ok(result)
}
