use reqwest::{Method, StatusCode};
use serde_json::{json, Value};
use tauri::State;

use crate::{
    current_config, request_empty, request_json, validate_text, ApiError, DesktopApiState,
};

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_login(
    email: String,
    password: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    state.private_playback.revoke();
    state.peer_ranges.revoke();
    state.shared_browser_bridge.revoke();
    validate_text(
        &email,
        1,
        320,
        "Email is required and must be at most 320 UTF-8 bytes.",
    )?;
    validate_text(
        &password,
        1,
        1_024,
        "Password is required and must be at most 1,024 UTF-8 bytes.",
    )?;
    request_json(
        &current_config(&state)?,
        Method::POST,
        "auth/login",
        Some(json!({ "email": email, "password": password })),
    )
    .await
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_register(
    email: String,
    password: String,
    username: String,
    display_name: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    state.private_playback.revoke();
    state.peer_ranges.revoke();
    state.shared_browser_bridge.revoke();
    validate_text(
        &email,
        1,
        320,
        "Email is required and must be at most 320 UTF-8 bytes.",
    )?;
    validate_text(
        &password,
        1,
        1_024,
        "Password is required and must be at most 1,024 UTF-8 bytes.",
    )?;
    validate_text(
        &username,
        1,
        24,
        "Username is required and must be at most 24 UTF-8 bytes.",
    )?;
    validate_text(
        &display_name,
        1,
        200,
        "Display name is required and must be at most 200 UTF-8 bytes.",
    )?;
    request_json(
        &current_config(&state)?,
        Method::POST,
        "auth/register",
        Some(json!({
            "email": email,
            "password": password,
            "username": username,
            "displayName": display_name,
        })),
    )
    .await
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_update_profile(
    username: Option<String>,
    display_name: Option<String>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    if username.is_none() && display_name.is_none() {
        return Err(ApiError::validation(
            "Provide a username or display name to update.",
        ));
    }
    if let Some(username) = &username {
        validate_text(
            username,
            1,
            24,
            "Username is required and must be at most 24 UTF-8 bytes.",
        )?;
    }
    if let Some(display_name) = &display_name {
        validate_text(
            display_name,
            1,
            200,
            "Display name is required and must be at most 200 UTF-8 bytes.",
        )?;
    }

    let mut body = serde_json::Map::new();
    if let Some(username) = username {
        body.insert("username".into(), json!(username));
    }
    if let Some(display_name) = display_name {
        body.insert("displayName".into(), json!(display_name));
    }
    let result = request_json(
        &current_config(&state)?,
        Method::PATCH,
        "auth/profile",
        Some(Value::Object(body)),
    )
    .await;
    match result {
        Err(error) if error.status == Some(StatusCode::CONFLICT.as_u16()) => {
            Err(ApiError::username_unavailable())
        }
        response => response,
    }
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_me(state: State<'_, DesktopApiState>) -> Result<Value, ApiError> {
    let config = current_config(&state)?;
    match request_json(&config, Method::GET, "auth/me", None).await {
        Ok(user) => Ok(user),
        Err(error) if error.status == Some(StatusCode::UNAUTHORIZED.as_u16()) => {
            Ok(json!({ "user": null }))
        }
        Err(error) => Err(error),
    }
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_get_settings(
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    let result = request_json(&current_config(&state)?, Method::GET, "auth/settings", None).await?;
    validate_account_settings(result)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_update_data_saver_mode(
    data_saver_mode: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    if !matches!(
        data_saver_mode.as_str(),
        "auto" | "high" | "balanced" | "data-saver" | "extreme" | "audio-only"
    ) {
        return Err(ApiError::validation("Choose a supported Data Saver mode."));
    }
    let result = request_json(
        &current_config(&state)?,
        Method::PATCH,
        "auth/settings",
        Some(json!({ "dataSaverMode": data_saver_mode })),
    )
    .await?;
    validate_account_settings(result)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_update_youtube_controls_mode(
    youtube_controls_mode: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    if !matches!(youtube_controls_mode.as_str(), "watch" | "native" | "youtube") {
        return Err(ApiError::validation("Choose a supported YouTube controls mode."));
    }
    let result = request_json(
        &current_config(&state)?,
        Method::PATCH,
        "auth/settings",
        Some(json!({ "youtubeControlsMode": youtube_controls_mode })),
    ).await?;
    validate_account_settings(result)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_update_settings(
    show_presence_to_friends: bool,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    let result = request_json(
        &current_config(&state)?,
        Method::PATCH,
        "auth/settings",
        Some(json!({ "showPresenceToFriends": show_presence_to_friends })),
    )
    .await?;
    validate_account_settings(result)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_update_custom_status(
    custom_status: Option<String>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    if let Some(value) = custom_status.as_deref() {
        if value.trim().is_empty()
            || value.trim() != value
            || value.chars().count() > 80
            || value.chars().any(char::is_control)
        {
            return Err(ApiError::validation(
                "Custom status must be trimmed plain text up to 80 characters.",
            ));
        }
    }
    let result = request_json(
        &current_config(&state)?,
        Method::PATCH,
        "auth/settings",
        Some(json!({ "customStatus": custom_status })),
    )
    .await?;
    validate_account_settings(result)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_logout(state: State<'_, DesktopApiState>) -> Result<Value, ApiError> {
    state.private_playback.revoke();
    state.peer_ranges.revoke();
    state.shared_browser_bridge.revoke();
    request_empty(&current_config(&state)?, Method::POST, "auth/logout").await?;
    Ok(Value::Null)
}

fn validate_account_settings(value: Value) -> Result<Value, ApiError> {
    let object = value.as_object().ok_or_else(ApiError::response)?;
    if object.len() != 1 {
        return Err(ApiError::response());
    }
    let settings = object
        .get("settings")
        .and_then(Value::as_object)
        .filter(|settings| settings.len() == 4)
        .ok_or_else(ApiError::response)?;
    if settings
        .get("showPresenceToFriends")
        .and_then(Value::as_bool)
        .is_none()
    {
        return Err(ApiError::response());
    }
    let custom_status = settings
        .get("customStatus")
        .ok_or_else(ApiError::response)?;
    if !custom_status.is_null()
        && !custom_status.as_str().is_some_and(|value| {
            !value.is_empty()
                && value.trim() == value
                && value.chars().count() <= 80
                && !value.chars().any(char::is_control)
        })
    {
        return Err(ApiError::response());
    }
    if !settings
        .get("dataSaverMode")
        .and_then(Value::as_str)
        .is_some_and(|mode| {
            matches!(
                mode,
                "auto" | "high" | "balanced" | "data-saver" | "extreme" | "audio-only"
            )
        })
    {
        return Err(ApiError::response());
    }
    if !settings
        .get("youtubeControlsMode")
        .and_then(Value::as_str)
        .is_some_and(|mode| matches!(mode, "watch" | "native" | "youtube"))
    {
        return Err(ApiError::response());
    }
    Ok(value)
}
