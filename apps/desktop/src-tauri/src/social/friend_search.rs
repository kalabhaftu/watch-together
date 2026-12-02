use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use super::validate_profile_summary;
use crate::{current_config, request_json, ApiError, DesktopApiState};

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_search_friends(
    username: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_username(&username)?;
    let path = format!("friends/search?q={username}");
    let result = request_json(&current_config(&state)?, Method::GET, &path, None).await?;
    validate_search_response(result)
}

fn validate_username(username: &str) -> Result<(), ApiError> {
    if !(3..=24).contains(&username.len())
        || !username
            .bytes()
            .all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit() || byte == b'_')
    {
        return Err(ApiError::validation(
            "Username must be 3 to 24 lowercase letters, numbers, or underscores.",
        ));
    }
    Ok(())
}

fn validate_search_response(value: Value) -> Result<Value, ApiError> {
    let object = value.as_object().ok_or_else(ApiError::response)?;
    if object.len() != 1 {
        return Err(ApiError::response());
    }
    let users = object
        .get("users")
        .and_then(Value::as_array)
        .filter(|users| users.len() <= 1)
        .ok_or_else(ApiError::response)?;
    for user in users {
        validate_profile_summary(user)?;
    }
    Ok(json!({ "users": users }))
}
