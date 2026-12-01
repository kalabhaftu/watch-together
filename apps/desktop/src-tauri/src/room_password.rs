use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use crate::validation::validate_room_id;
use crate::{current_config, request_json, ApiError, DesktopApiState};

const MIN_PASSWORD_CHARACTERS: usize = 8;
const MAX_PASSWORD_CHARACTERS: usize = 128;

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_set_room_password(
    room_id: String,
    password: Option<String>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    if password.as_ref().is_some_and(|value| {
        let length = value.chars().count();
        !(MIN_PASSWORD_CHARACTERS..=MAX_PASSWORD_CHARACTERS).contains(&length)
    }) {
        return Err(ApiError::validation(
            "Room passwords must contain 8 to 128 characters.",
        ));
    }

    let response = request_json(
        &current_config(&state)?,
        Method::PATCH,
        &format!("rooms/{room_id}/password"),
        Some(json!({ "password": password })),
    )
    .await?;
    validate_password_update(&response, &room_id, password.is_some())?;
    Ok(response)
}

fn validate_password_update(
    value: &Value,
    expected_room_id: &str,
    expected_protected: bool,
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
    let password_protected = room
        .get("passwordProtected")
        .and_then(Value::as_bool)
        .ok_or_else(ApiError::response)?;
    if response.len() != 1
        || room.len() != 2
        || !id.eq_ignore_ascii_case(expected_room_id)
        || password_protected != expected_protected
    {
        return Err(ApiError::response());
    }
    Ok(())
}
