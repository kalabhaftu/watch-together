use std::net::IpAddr;

use reqwest::{Method, Url};
use serde_json::Value;
use tauri::State;

use crate::{
    current_config, request_json, valid_utc_timestamp, validate_room_id, ApiError, DesktopApiState,
};

const MAX_SERVER_URL_LENGTH: usize = 2_048;
const MAX_ROOM_NAME_LENGTH: usize = 128;
const MAX_TOKEN_LENGTH: usize = 8_192;

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_room_livekit_token(
    room_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    let room_id = room_id.to_ascii_lowercase();
    let response = request_json(
        &current_config(&state)?,
        Method::POST,
        &format!("rooms/{room_id}/livekit-token"),
        None,
    )
    .await?;
    validate_session(&response, &room_id)?;
    Ok(response)
}

fn validate_session(value: &Value, room_id: &str) -> Result<(), ApiError> {
    let object = value.as_object().ok_or_else(ApiError::response)?;
    if object.len() != 4 {
        return Err(ApiError::response());
    }

    let server_url = object
        .get("serverUrl")
        .and_then(Value::as_str)
        .filter(|value| value.len() <= MAX_SERVER_URL_LENGTH)
        .ok_or_else(ApiError::response)?;
    if !valid_server_url(server_url) {
        return Err(ApiError::response());
    }

    let room_name = object
        .get("roomName")
        .and_then(Value::as_str)
        .filter(|value| value.len() <= MAX_ROOM_NAME_LENGTH)
        .ok_or_else(ApiError::response)?;
    if room_name != format!("watch:{room_id}")
        || room_name.trim() != room_name
        || room_name.chars().any(char::is_control)
    {
        return Err(ApiError::response());
    }

    let token = object
        .get("token")
        .and_then(Value::as_str)
        .filter(|value| value.len() <= MAX_TOKEN_LENGTH)
        .ok_or_else(ApiError::response)?;
    if !valid_jwt_shape(token) {
        return Err(ApiError::response());
    }

    let expires_at = object
        .get("expiresAt")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    if !valid_utc_timestamp(expires_at) {
        return Err(ApiError::response());
    }

    Ok(())
}

pub(crate) fn valid_server_url(value: &str) -> bool {
    if value.is_empty() || value.len() > MAX_SERVER_URL_LENGTH {
        return false;
    }
    let Ok(url) = Url::parse(value) else {
        return false;
    };
    let Some(host) = url.host_str() else {
        return false;
    };
    let scheme_allowed = url.scheme() == "wss"
        || (cfg!(debug_assertions) && url.scheme() == "ws" && is_loopback_host(host));
    scheme_allowed
        && url.username().is_empty()
        && url.password().is_none()
        && url.query().is_none()
        && url.fragment().is_none()
}

fn is_loopback_host(host: &str) -> bool {
    let host = host
        .strip_prefix('[')
        .and_then(|value| value.strip_suffix(']'))
        .unwrap_or(host);
    let normalized = host.to_ascii_lowercase();
    normalized == "localhost"
        || normalized.ends_with(".localhost")
        || normalized
            .parse::<IpAddr>()
            .is_ok_and(|address| address.is_loopback())
}

pub(crate) fn valid_jwt_shape(value: &str) -> bool {
    let mut segments = value.split('.');
    let valid_segment = |segment: &str| {
        !segment.is_empty()
            && segment
                .bytes()
                .all(|byte| byte.is_ascii_alphanumeric() || byte == b'_' || byte == b'-')
    };
    matches!(
        (segments.next(), segments.next(), segments.next(), segments.next()),
        (Some(header), Some(payload), Some(signature), None)
            if valid_segment(header) && valid_segment(payload) && valid_segment(signature)
    )
}
