use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use super::validate_profile_summary;
use crate::validation::validate_room_id;
use crate::{
    current_config, request_json, request_no_content, valid_utc_timestamp, ApiError,
    DesktopApiState,
};

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_list_friends(
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    let result = request_json(&current_config(&state)?, Method::GET, "friends", None).await?;
    validate_friend_list(result)
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_send_friend_request(
    username: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_username(&username)?;
    let result = request_json(
        &current_config(&state)?,
        Method::POST,
        "friends/requests",
        Some(json!({ "username": username })),
    )
    .await?;
    validate_friend_request_response(result)
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_accept_friend_request(
    request_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_identifier(&request_id)?;
    let result = request_json(
        &current_config(&state)?,
        Method::POST,
        &format!(
            "friends/requests/{}/accept",
            request_id.to_ascii_lowercase()
        ),
        None,
    )
    .await?;
    validate_accept_friend_response(result)
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_remove_friend_request(
    request_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<(), ApiError> {
    validate_identifier(&request_id)?;
    request_no_content(
        &current_config(&state)?,
        Method::DELETE,
        &format!("friends/requests/{}", request_id.to_ascii_lowercase()),
    )
    .await
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_remove_friend(
    friend_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<(), ApiError> {
    validate_identifier(&friend_id)?;
    request_no_content(
        &current_config(&state)?,
        Method::DELETE,
        &format!("friends/{}", friend_id.to_ascii_lowercase()),
    )
    .await
}

fn validate_username(username: &str) -> Result<(), ApiError> {
    if !(3..=24).contains(&username.len())
        || !username
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'_')
    {
        return Err(ApiError::validation(
            "Username must be 3 to 24 ASCII letters, numbers, or underscores.",
        ));
    }
    Ok(())
}

fn validate_identifier(value: &str) -> Result<(), ApiError> {
    validate_room_id(value).map_err(|_| ApiError::validation("Friend identifier is invalid."))
}

fn validate_friend_request_response(value: Value) -> Result<Value, ApiError> {
    let object = value.as_object().ok_or_else(ApiError::response)?;
    if object.len() != 1 {
        return Err(ApiError::response());
    }
    validate_friend_request(object.get("request").ok_or_else(ApiError::response)?)?;
    Ok(value)
}

fn validate_accept_friend_response(value: Value) -> Result<Value, ApiError> {
    let object = value.as_object().ok_or_else(ApiError::response)?;
    if object.len() != 1 {
        return Err(ApiError::response());
    }
    validate_profile_summary(object.get("friend").ok_or_else(ApiError::response)?)?;
    Ok(value)
}

fn validate_friend_list(value: Value) -> Result<Value, ApiError> {
    let object = value.as_object().ok_or_else(ApiError::response)?;
    if object.len() != 3 {
        return Err(ApiError::response());
    }
    let friends = object
        .get("friends")
        .and_then(Value::as_array)
        .filter(|friends| friends.len() <= 200)
        .ok_or_else(ApiError::response)?;
    let incoming = object
        .get("incomingRequests")
        .and_then(Value::as_array)
        .filter(|requests| requests.len() <= 100)
        .ok_or_else(ApiError::response)?;
    let outgoing = object
        .get("outgoingRequests")
        .and_then(Value::as_array)
        .filter(|requests| requests.len() <= 100)
        .ok_or_else(ApiError::response)?;
    for friend in friends {
        validate_friend(friend)?;
    }
    for request in incoming.iter().chain(outgoing) {
        validate_friend_request(request)?;
    }
    Ok(value)
}

fn validate_friend(value: &Value) -> Result<(), ApiError> {
    let friend = value.as_object().ok_or_else(ApiError::response)?;
    let expected_fields = if friend.contains_key("statusText") {
        6
    } else {
        5
    };
    if friend.len() != expected_fields {
        return Err(ApiError::response());
    }
    if let Some(status_text) = friend.get("statusText") {
        if !status_text.is_null()
            && !status_text.as_str().is_some_and(|value| {
                !value.is_empty()
                    && value.trim() == value
                    && value.chars().count() <= 80
                    && !value.chars().any(char::is_control)
            })
        {
            return Err(ApiError::response());
        }
    }
    validate_profile_summary(&json!({
        "id": friend.get("id").and_then(Value::as_str).ok_or_else(ApiError::response)?,
        "username": friend.get("username").and_then(Value::as_str).ok_or_else(ApiError::response)?,
        "displayName": friend.get("displayName").and_then(Value::as_str).ok_or_else(ApiError::response)?,
    }))?;
    let created_at = friend
        .get("createdAt")
        .and_then(Value::as_str)
        .filter(|value| valid_utc_timestamp(value))
        .ok_or_else(ApiError::response)?;
    let _created_at = created_at;
    let presence = friend
        .get("presence")
        .and_then(Value::as_object)
        .filter(|presence| presence.len() == 2)
        .ok_or_else(ApiError::response)?;
    let status = presence.get("status").and_then(Value::as_str);
    if !matches!(status, Some("online" | "offline")) {
        return Err(ApiError::response());
    }
    let last_seen = presence.get("lastSeenAt").ok_or_else(ApiError::response)?;
    if !last_seen.is_null() && !last_seen.as_str().is_some_and(valid_utc_timestamp) {
        return Err(ApiError::response());
    }
    Ok(())
}

fn validate_friend_request(value: &Value) -> Result<(), ApiError> {
    let request = value.as_object().ok_or_else(ApiError::response)?;
    if request.len() != 3 {
        return Err(ApiError::response());
    }
    let id = request
        .get("id")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_room_id(id).map_err(|_| ApiError::response())?;
    if !request
        .get("createdAt")
        .and_then(Value::as_str)
        .is_some_and(valid_utc_timestamp)
    {
        return Err(ApiError::response());
    }
    validate_profile_summary(request.get("user").ok_or_else(ApiError::response)?)
}
