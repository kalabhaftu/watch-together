use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use super::validate_profile_summary;
use crate::validation::validate_room_id;
use crate::{current_config, request_json, valid_utc_timestamp, ApiError, DesktopApiState};

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_list_blocks(
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    let result = request_json(&current_config(&state)?, Method::GET, "blocks", None).await?;
    validate_block_list(result)
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_create_block(
    user_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&user_id)?;
    let result = request_json(
        &current_config(&state)?,
        Method::POST,
        "blocks",
        Some(json!({ "userId": user_id })),
    )
    .await?;
    validate_block_response(result, &user_id)
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_remove_block(
    user_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&user_id)?;
    let result = request_json(
        &current_config(&state)?,
        Method::DELETE,
        &format!("blocks/{user_id}"),
        None,
    )
    .await?;
    let object = result.as_object().ok_or_else(ApiError::response)?;
    if object.len() != 1 || object.get("removed").and_then(Value::as_bool) != Some(true) {
        return Err(ApiError::response());
    }
    Ok(result)
}

fn validate_block_list(value: Value) -> Result<Value, ApiError> {
    let object = value.as_object().ok_or_else(ApiError::response)?;
    if object.len() != 1 {
        return Err(ApiError::response());
    }
    let blocks = object
        .get("blocks")
        .and_then(Value::as_array)
        .ok_or_else(ApiError::response)?;
    for block in blocks {
        validate_block(block)?;
    }
    Ok(value)
}

fn validate_block_response(value: Value, expected_user_id: &str) -> Result<Value, ApiError> {
    let object = value.as_object().ok_or_else(ApiError::response)?;
    if object.len() != 1 {
        return Err(ApiError::response());
    }
    let block = object.get("block").ok_or_else(ApiError::response)?;
    validate_block(block)?;
    if !block
        .get("userId")
        .and_then(Value::as_str)
        .is_some_and(|user_id| user_id.eq_ignore_ascii_case(expected_user_id))
    {
        return Err(ApiError::response());
    }
    Ok(value)
}

fn validate_block(value: &Value) -> Result<(), ApiError> {
    let block = value.as_object().ok_or_else(ApiError::response)?;
    if block.len() != 4 {
        return Err(ApiError::response());
    }
    let user_id = block
        .get("userId")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_room_id(user_id).map_err(|_| ApiError::response())?;
    validate_profile_summary(&json!({
        "id": user_id,
        "username": block.get("username").and_then(Value::as_str).ok_or_else(ApiError::response)?,
        "displayName": block.get("displayName").and_then(Value::as_str).ok_or_else(ApiError::response)?,
    }))?;
    if !block
        .get("blockedAt")
        .and_then(Value::as_str)
        .is_some_and(valid_utc_timestamp)
    {
        return Err(ApiError::response());
    }
    Ok(())
}
