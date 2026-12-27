use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use crate::{
    current_config, request_json, valid_utc_timestamp, validate_room_id, ApiError, DesktopApiState,
};

fn identifier(value: &str) -> Result<String, ApiError> {
    validate_room_id(value)?;
    Ok(value.to_ascii_lowercase())
}

fn valid_id(value: Option<&Value>) -> bool {
    value
        .and_then(Value::as_str)
        .is_some_and(|id| validate_room_id(id).is_ok())
}

fn validate_call(call: &Value) -> Result<(), ApiError> {
    let object = call.as_object().ok_or_else(ApiError::response)?;
    if object.len() != 10
        || ["id", "conversationId", "callerId", "calleeId"]
            .iter()
            .any(|key| !valid_id(object.get(*key)))
        || !matches!(
            object.get("kind").and_then(Value::as_str),
            Some("audio" | "video")
        )
        || !matches!(
            object.get("status").and_then(Value::as_str),
            Some("ringing" | "active" | "ended" | "declined" | "missed" | "cancelled")
        )
        || ["createdAt", "expiresAt"].iter().any(|key| {
            !object
                .get(*key)
                .and_then(Value::as_str)
                .is_some_and(valid_utc_timestamp)
        })
        || ["acceptedAt", "endedAt"].iter().any(|key| {
            !object
                .get(*key)
                .is_some_and(|v| v.is_null() || v.as_str().is_some_and(valid_utc_timestamp))
        })
    {
        return Err(ApiError::response());
    }
    Ok(())
}

#[tauri::command]
pub(crate) async fn desktop_open_direct_calls(
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    let response = request_json(
        &current_config(&state)?,
        Method::GET,
        "direct-calls/open",
        None,
    )
    .await?;
    let calls = response
        .get("calls")
        .and_then(Value::as_array)
        .filter(|v| v.len() <= 50)
        .ok_or_else(ApiError::response)?;
    for call in calls {
        validate_call(call)?;
        if !matches!(
            call.get("status").and_then(Value::as_str),
            Some("ringing" | "active")
        ) {
            return Err(ApiError::response());
        }
    }
    Ok(response)
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_start_direct_call(
    conversation_id: String,
    request_id: String,
    kind: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    let conversation_id = identifier(&conversation_id)?;
    let request_id = identifier(&request_id)?;
    if !matches!(kind.as_str(), "audio" | "video") {
        return Err(ApiError::validation("Choose an audio or video call."));
    }
    let response = request_json(
        &current_config(&state)?,
        Method::POST,
        &format!("direct-calls/conversations/{conversation_id}/call"),
        Some(json!({ "requestId": request_id, "kind": kind })),
    )
    .await?;
    let call = response.get("call").ok_or_else(ApiError::response)?;
    validate_call(call)?;
    if call.get("conversationId").and_then(Value::as_str) != Some(conversation_id.as_str()) {
        return Err(ApiError::response());
    }
    Ok(response)
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_update_direct_call(
    call_id: String,
    action: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    let call_id = identifier(&call_id)?;
    if !matches!(action.as_str(), "accept" | "decline" | "end") {
        return Err(ApiError::validation("Invalid call action."));
    }
    let response = request_json(
        &current_config(&state)?,
        Method::POST,
        &format!("direct-calls/{call_id}/{action}"),
        None,
    )
    .await?;
    let call = response.get("call").ok_or_else(ApiError::response)?;
    validate_call(call)?;
    if call.get("id").and_then(Value::as_str) != Some(call_id.as_str()) {
        return Err(ApiError::response());
    }
    Ok(response)
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_direct_call_token(
    call_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    let call_id = identifier(&call_id)?;
    let response = request_json(
        &current_config(&state)?,
        Method::POST,
        &format!("direct-calls/{call_id}/token"),
        None,
    )
    .await?;
    let call = response.get("call").ok_or_else(ApiError::response)?;
    validate_call(call)?;
    if call.get("id").and_then(Value::as_str) != Some(call_id.as_str())
        || call.get("status").and_then(Value::as_str) != Some("active")
        || response.get("roomName").and_then(Value::as_str)
            != Some(format!("watch-call:{call_id}").as_str())
        || !response
            .get("serverUrl")
            .and_then(Value::as_str)
            .is_some_and(crate::room_livekit::valid_server_url)
        || !response
            .get("token")
            .and_then(Value::as_str)
            .is_some_and(|v| v.len() <= 8192 && crate::room_livekit::valid_jwt_shape(v))
        || !response
            .get("expiresAt")
            .and_then(Value::as_str)
            .is_some_and(valid_utc_timestamp)
    {
        return Err(ApiError::response());
    }
    Ok(response)
}
