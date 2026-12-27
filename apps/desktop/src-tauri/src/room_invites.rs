use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use crate::validation::validate_room_id;
use crate::{current_config, request_json, ApiError, DesktopApiState};

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_create_invite(
    room_id: String,
    expires_in_minutes: Option<u32>,
    max_uses: Option<u32>,
    allow_guests: Option<bool>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    if expires_in_minutes.is_some_and(|value| !(1..=10_080).contains(&value)) {
        return Err(ApiError::validation(
            "Invite expiry must be from 1 minute to 7 days.",
        ));
    }
    if max_uses.is_some_and(|value| !(1..=50).contains(&value)) {
        return Err(ApiError::validation(
            "Invite use limit must be from 1 to 50.",
        ));
    }

    let mut body = serde_json::Map::new();
    if let Some(value) = expires_in_minutes {
        body.insert("expiresInMinutes".into(), json!(value));
    }
    if let Some(value) = max_uses {
        body.insert("maxUses".into(), json!(value));
    }
    body.insert("allowGuests".into(), json!(allow_guests.unwrap_or(true)));
    request_json(
        &current_config(&state)?,
        Method::POST,
        &format!("rooms/{room_id}/invites"),
        Some(Value::Object(body)),
    )
    .await
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_join_invite(
    token: String,
    password: Option<String>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    let valid_length = token.len() == 12
        || token.len() == 43
        || (token.len() == 22
            && matches!(
                token.as_bytes().last().copied(),
                Some(b'A' | b'Q' | b'g' | b'w')
            ));
    if !valid_length
        || !token
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'_' || byte == b'-')
    {
        return Err(ApiError::validation("Invite token is invalid."));
    }
    if password.as_ref().is_some_and(|value| {
        let length = value.chars().count();
        !(8..=128).contains(&length)
    }) {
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
        "rooms/join",
        Some(body),
    )
    .await
    .map_err(|error| {
        // The reusable-invite join API reserves 403 for its generic password failure.
        if error.status == Some(reqwest::StatusCode::FORBIDDEN.as_u16()) {
            ApiError::room_password_invalid()
        } else {
            error
        }
    })
}
