use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use crate::validation::validate_room_id;
use crate::{current_config, request_json, ApiError, DesktopApiState};

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_update_room_metadata(
    room_id: String,
    name: String,
    description: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;

    let name = name.trim();
    if name.is_empty()
        || name.chars().count() > 80
        || name.len() > 320
        || name.chars().any(char::is_control)
    {
        return Err(ApiError::validation(
            "Room name must contain 1 to 80 characters.",
        ));
    }

    let description = description.trim();
    if description.chars().count() > 500 || description.len() > 2_000 || description.contains('\0')
    {
        return Err(ApiError::validation(
            "Room description must contain at most 500 characters.",
        ));
    }

    request_json(
        &current_config(&state)?,
        Method::PATCH,
        &format!("rooms/{room_id}/metadata"),
        Some(json!({ "name": name, "description": description })),
    )
    .await
}
