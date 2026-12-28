use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use crate::{
    current_config, request_json, request_no_content_json, validate_room_id, validate_text,
    ApiError, DesktopApiState,
};

#[tauri::command]
pub(super) async fn desktop_start_guest(
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    state.private_playback.revoke();
    state.peer_ranges.revoke();
    state.shared_browser_bridge.revoke();
    request_json(&current_config(&state)?, Method::POST, "auth/guest", None).await
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_upgrade_guest(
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
        Method::PATCH,
        "auth/guest",
        Some(json!({ "email": email, "password": password })),
    )
    .await
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_resend_guest_verification(
    email: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_text(
        &email,
        1,
        320,
        "Email is required and must be at most 320 UTF-8 bytes.",
    )?;
    request_json(
        &current_config(&state)?,
        Method::POST,
        "auth/resend-verification",
        Some(json!({ "email": email })),
    )
    .await
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_clear_guest(
    account_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<(), ApiError> {
    state.private_playback.revoke();
    state.peer_ranges.revoke();
    state.shared_browser_bridge.revoke();
    validate_room_id(&account_id)?;
    request_no_content_json(
        &current_config(&state)?,
        Method::DELETE,
        "auth/guest",
        json!({ "accountId": account_id }),
    )
    .await
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_join_guest_invite(
    token: String,
    password: Option<String>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    if token.len() != 43
        || !token
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'_' | b'-'))
    {
        return Err(ApiError::validation("Invite token is invalid."));
    }
    if password
        .as_ref()
        .is_some_and(|value| !(8..=128).contains(&value.chars().count()))
    {
        return Err(ApiError::validation(
            "Room passwords must contain 8 to 128 characters.",
        ));
    }
    let body = match password {
        Some(password) => json!({ "token": token, "password": password }),
        None => json!({ "token": token }),
    };
    request_json(
        &current_config(&state)?,
        Method::POST,
        "room-guest/join",
        Some(body),
    )
    .await
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_get_guest_room(
    room_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    request_json(
        &current_config(&state)?,
        Method::GET,
        &format!("room-guest/{room_id}"),
        None,
    )
    .await
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_check_guest_youtube(
    room_id: String,
    video_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    if video_id.len() != 11
        || !video_id
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'_' | b'-'))
    {
        return Err(ApiError::validation("YouTube video identifier is invalid."));
    }
    request_json(
        &current_config(&state)?,
        Method::GET,
        &format!("room-guest/{room_id}/youtube/{video_id}"),
        None,
    )
    .await
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_promote_guest_room(
    room_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    request_json(
        &current_config(&state)?,
        Method::POST,
        &format!("room-guest/{room_id}/promote"),
        None,
    )
    .await
}
