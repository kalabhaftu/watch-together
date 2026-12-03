use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use crate::{current_config, request_json, request_no_content_json, ApiError, DesktopApiState};

const MAX_ACCOUNT_SESSIONS: usize = 100;

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_list_account_sessions(
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    let response =
        request_json(&current_config(&state)?, Method::GET, "auth/sessions", None).await?;
    validate_account_sessions(response)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_revoke_account_session(
    session_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<(), ApiError> {
    let session_id = validate_session_id(&session_id)?;
    request_no_content_json(
        &current_config(&state)?,
        Method::PATCH,
        "auth/sessions",
        json!({ "sessionId": session_id }),
    )
    .await
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_revoke_other_account_sessions(
    state: State<'_, DesktopApiState>,
) -> Result<(), ApiError> {
    request_no_content_json(
        &current_config(&state)?,
        Method::PATCH,
        "auth/sessions",
        json!({ "revokeOtherSessions": true }),
    )
    .await
}

fn validate_account_sessions(value: Value) -> Result<Value, ApiError> {
    let response = value.as_object().ok_or_else(ApiError::response)?;
    if response.len() != 2 {
        return Err(ApiError::response());
    }
    let sessions = response
        .get("sessions")
        .and_then(Value::as_array)
        .filter(|items| !items.is_empty() && items.len() <= MAX_ACCOUNT_SESSIONS)
        .ok_or_else(ApiError::response)?;
    let has_more = response
        .get("hasMore")
        .and_then(Value::as_bool)
        .ok_or_else(ApiError::response)?;
    if has_more && sessions.len() != MAX_ACCOUNT_SESSIONS {
        return Err(ApiError::response());
    }

    let mut ids = std::collections::HashSet::with_capacity(sessions.len());
    for (index, candidate) in sessions.iter().enumerate() {
        let session = candidate.as_object().ok_or_else(ApiError::response)?;
        if session.len() != 4 {
            return Err(ApiError::response());
        }
        let id = session
            .get("id")
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?;
        validate_session_id(id).map_err(|_| ApiError::response())?;
        if !ids.insert(id.to_ascii_lowercase()) {
            return Err(ApiError::response());
        }
        let created_at = session
            .get("createdAt")
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?;
        let expires_at = session
            .get("expiresAt")
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?;
        if !is_canonical_utc_timestamp(created_at) || !is_canonical_utc_timestamp(expires_at) {
            return Err(ApiError::response());
        }
        if session.get("isCurrent").and_then(Value::as_bool) != Some(index == 0) {
            return Err(ApiError::response());
        }
    }

    Ok(value)
}

fn validate_session_id(value: &str) -> Result<String, ApiError> {
    let bytes = value.as_bytes();
    if bytes.len() != 36
        || !bytes.iter().enumerate().all(|(index, byte)| match index {
            8 | 13 | 18 | 23 => *byte == b'-',
            _ => byte.is_ascii_hexdigit(),
        })
    {
        return Err(ApiError::validation("Session identifier is invalid."));
    }
    Ok(value.to_ascii_lowercase())
}

fn is_canonical_utc_timestamp(value: &str) -> bool {
    let bytes = value.as_bytes();
    if bytes.len() != 24
        || bytes[4] != b'-'
        || bytes[7] != b'-'
        || bytes[10] != b'T'
        || bytes[13] != b':'
        || bytes[16] != b':'
        || bytes[19] != b'.'
        || bytes[23] != b'Z'
        || !bytes.iter().enumerate().all(|(index, byte)| {
            matches!(index, 4 | 7 | 10 | 13 | 16 | 19 | 23) || byte.is_ascii_digit()
        })
    {
        return false;
    }

    let part = |start: usize, end: usize| value[start..end].parse::<u32>().ok();
    let Some(year) = part(0, 4) else { return false };
    let Some(month) = part(5, 7) else {
        return false;
    };
    let Some(day) = part(8, 10) else { return false };
    let Some(hour) = part(11, 13) else {
        return false;
    };
    let Some(minute) = part(14, 16) else {
        return false;
    };
    let Some(second) = part(17, 19) else {
        return false;
    };
    let Some(_millisecond) = part(20, 23) else {
        return false;
    };

    let days_in_month = match month {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        2 if year % 4 == 0 && (year % 100 != 0 || year % 400 == 0) => 29,
        2 => 28,
        _ => return false,
    };
    (1..=days_in_month).contains(&day) && hour <= 23 && minute <= 59 && second <= 59
}
