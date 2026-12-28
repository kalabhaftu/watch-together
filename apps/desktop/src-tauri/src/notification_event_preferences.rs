use reqwest::Method;
use serde::Deserialize;
use serde_json::{json, Value};
use tauri::State;

use crate::{current_config, request_json, ApiError, DesktopApiState};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) enum NotificationEvent {
    MediaProcessing,
    AccountSecurity,
}

impl NotificationEvent {
    fn path(&self) -> &'static str {
        match self {
            Self::MediaProcessing => "notifications/media-processing-preference",
            Self::AccountSecurity => "notifications/account-security-preference",
        }
    }
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_get_notification_event_preference(
    event: NotificationEvent,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    let result = request_json(&current_config(&state)?, Method::GET, event.path(), None).await?;
    validate_preference(result)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_update_notification_event_preference(
    event: NotificationEvent,
    enabled: bool,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    let result = request_json(
        &current_config(&state)?,
        Method::PATCH,
        event.path(),
        Some(json!({ "enabled": enabled })),
    )
    .await?;
    validate_preference(result)
}

fn validate_preference(value: Value) -> Result<Value, ApiError> {
    if !value.as_object().is_some_and(|object| {
        object.len() == 1 && object.get("enabled").and_then(Value::as_bool).is_some()
    }) {
        return Err(ApiError::response());
    }
    Ok(value)
}
