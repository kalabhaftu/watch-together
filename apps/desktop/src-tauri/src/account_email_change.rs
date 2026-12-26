use reqwest::Method;
use serde_json::json;
use tauri::State;

use crate::{current_config, request_json, validate_text, ApiError, DesktopApiState};

const REQUEST_MESSAGE: &str =
    "If the request can be completed, a confirmation link will be sent to the new address.";

fn valid_email(value: &str) -> bool {
    if value.is_empty()
        || value.chars().count() > 320
        || value.trim() != value
        || value.chars().any(|c| c.is_whitespace() || c.is_control())
    {
        return false;
    }
    let Some((local, domain)) = value.split_once('@') else {
        return false;
    };
    let Some((prefix, suffix)) = domain.rsplit_once('.') else {
        return false;
    };
    !local.is_empty() && !domain.contains('@') && !prefix.is_empty() && !suffix.is_empty()
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_request_account_email_change(
    email: String,
    current_password: String,
    state: State<'_, DesktopApiState>,
) -> Result<(), ApiError> {
    if !valid_email(&email) {
        return Err(ApiError::validation("Enter a valid email address."));
    }
    validate_text(
        &current_password,
        1,
        1_024,
        "Current password is required and must be at most 1,024 UTF-8 bytes.",
    )?;
    let result = request_json(
        &current_config(&state)?,
        Method::POST,
        "auth/email-change/request",
        Some(json!({ "email": email, "currentPassword": current_password })),
    )
    .await?;
    let object = result.as_object().ok_or_else(ApiError::response)?;
    if object.len() != 1
        || object.get("message").and_then(|value| value.as_str()) != Some(REQUEST_MESSAGE)
    {
        return Err(ApiError::response());
    }
    Ok(())
}
