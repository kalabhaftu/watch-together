use reqwest::Method;
use serde_json::Value;
use tauri::State;

use crate::{current_config, request_json, ApiError, DesktopApiState};

const PREFERENCE_KEYS: [&str; 6] = [
    "friendRequests",
    "directMessages",
    "roomMentions",
    "roomInvitations",
    "mediaProcessing",
    "accountSecurity",
];

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_get_unified_notification_preferences(
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    let result = request_json(
        &current_config(&state)?,
        Method::GET,
        "notifications/unified-preferences",
        None,
    )
    .await?;
    validate_response(result)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_update_unified_notification_preferences(
    changes: Value,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    if !changes.as_object().is_some_and(|fields| {
        !fields.is_empty()
            && fields
                .iter()
                .all(|(key, value)| PREFERENCE_KEYS.contains(&key.as_str()) && value.is_boolean())
    }) {
        return Err(ApiError::validation(
            "Provide at least one valid notification preference.",
        ));
    }
    let result = request_json(
        &current_config(&state)?,
        Method::PATCH,
        "notifications/unified-preferences",
        Some(changes),
    )
    .await?;
    validate_response(result)
}

fn validate_response(value: Value) -> Result<Value, ApiError> {
    let response = value.as_object().ok_or_else(ApiError::response)?;
    let preferences = response
        .get("preferences")
        .and_then(Value::as_object)
        .ok_or_else(ApiError::response)?;
    if response.len() != 1
        || preferences.len() != PREFERENCE_KEYS.len()
        || !PREFERENCE_KEYS
            .iter()
            .all(|key| preferences.get(*key).is_some_and(Value::is_boolean))
    {
        return Err(ApiError::response());
    }
    Ok(value)
}
