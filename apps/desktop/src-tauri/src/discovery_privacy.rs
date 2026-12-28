use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use crate::{current_config, request_json, ApiError, DesktopApiState};

#[tauri::command]
pub(super) async fn desktop_get_discovery_privacy(
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    let result = request_json(
        &current_config(&state)?,
        Method::GET,
        "auth/discovery-privacy",
        None,
    )
    .await?;
    validate_discovery_privacy(result)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_update_discovery_privacy(
    findable_by_username: bool,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    let result = request_json(
        &current_config(&state)?,
        Method::PATCH,
        "auth/discovery-privacy",
        Some(json!({ "findableByUsername": findable_by_username })),
    )
    .await?;
    validate_discovery_privacy(result)
}

fn validate_discovery_privacy(value: Value) -> Result<Value, ApiError> {
    let root = value
        .as_object()
        .filter(|root| root.len() == 1)
        .ok_or_else(ApiError::response)?;
    let privacy = root
        .get("discoveryPrivacy")
        .and_then(Value::as_object)
        .filter(|privacy| privacy.len() == 1)
        .ok_or_else(ApiError::response)?;
    if privacy
        .get("findableByUsername")
        .and_then(Value::as_bool)
        .is_none()
    {
        return Err(ApiError::response());
    }
    Ok(value)
}
