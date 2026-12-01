use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use crate::{
    current_config, request_json, validate_media_url, validate_text, ApiError, DesktopApiState,
};

const GENERIC_RESET_MESSAGE: &str =
    "If an account matches that email, we will send a password reset link.";

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_request_password_reset(
    email: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_text(
        &email,
        1,
        320,
        "Email is required and must be at most 320 UTF-8 bytes.",
    )?;

    let response = request_json(
        &current_config(&state)?,
        Method::POST,
        "auth/request-password-reset",
        Some(json!({ "email": email })),
    )
    .await?;

    validate_reset_request_response(response)
}

fn validate_reset_request_response(value: Value) -> Result<Value, ApiError> {
    let response = value.as_object().ok_or_else(ApiError::response)?;
    if response.len() != 1 && response.len() != 2 {
        return Err(ApiError::response());
    }
    if response
        .keys()
        .any(|key| key != "message" && key != "resetUrl")
    {
        return Err(ApiError::response());
    }
    if response.get("message").and_then(Value::as_str) != Some(GENERIC_RESET_MESSAGE) {
        return Err(ApiError::response());
    }

    let reset_url = match response.get("resetUrl") {
        None => None,
        Some(Value::String(value)) => {
            let normalized = validate_media_url(value).map_err(|_| ApiError::response())?;
            if normalized != *value {
                return Err(ApiError::response());
            }
            Some(normalized)
        }
        Some(_) => return Err(ApiError::response()),
    };

    let mut result = json!({ "message": GENERIC_RESET_MESSAGE });
    if let Some(reset_url) = reset_url {
        result["resetUrl"] = Value::String(reset_url);
    }
    Ok(result)
}
