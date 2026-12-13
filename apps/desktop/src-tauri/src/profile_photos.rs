use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use crate::{current_config, request_bounded_bytes, request_json, ApiError, DesktopApiState};

const MAX_PROFILE_PHOTO_BYTES: usize = 512 * 1024;
const PROFILE_PHOTO_PATH: &str = "profile-photos/me";

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_get_profile_photo(
    account_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Option<Vec<u8>>, ApiError> {
    let account_id = validate_account_id(&account_id)?;
    let config = current_config(&state)?;
    get_visible_profile_photo(&config, &account_id, &account_id).await
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_get_visible_profile_photo(
    account_id: String,
    target_user_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Option<Vec<u8>>, ApiError> {
    let account_id = validate_account_id(&account_id)?;
    let target_user_id = validate_account_id(&target_user_id)?;
    get_visible_profile_photo(&current_config(&state)?, &account_id, &target_user_id).await
}

async fn get_visible_profile_photo(
    config: &crate::ApiConfig,
    account_id: &str,
    target_user_id: &str,
) -> Result<Option<Vec<u8>>, ApiError> {
    require_current_account(config, account_id).await?;

    let photo = request_bounded_bytes(
        config,
        Method::GET,
        &format!("profile-photos/{target_user_id}"),
        None,
        "image/png",
        None,
        "image/png",
        MAX_PROFILE_PHOTO_BYTES,
    )
    .await;
    require_current_account(config, account_id).await?;

    match photo {
        Ok(bytes) => {
            validate_profile_png(&bytes)?;
            Ok(Some(bytes))
        }
        Err(error) if error.status == Some(404) => Ok(None),
        Err(error) => Err(error),
    }
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_save_profile_photo(
    account_id: String,
    image: Vec<u8>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    let account_id = validate_account_id(&account_id)?;
    validate_profile_png(&image)?;
    let config = current_config(&state)?;
    require_current_account(&config, &account_id).await?;

    let response = request_bounded_bytes(
        &config,
        Method::PUT,
        PROFILE_PHOTO_PATH,
        Some("application/octet-stream"),
        "application/json",
        Some(image),
        "application/json",
        1_024,
    )
    .await?;
    require_current_account(&config, &account_id).await?;
    validate_action_response(&response, "saved")
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_remove_profile_photo(
    account_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    let account_id = validate_account_id(&account_id)?;
    let config = current_config(&state)?;
    require_current_account(&config, &account_id).await?;

    let response = request_bounded_bytes(
        &config,
        Method::DELETE,
        PROFILE_PHOTO_PATH,
        None,
        "application/json",
        None,
        "application/json",
        1_024,
    )
    .await?;
    require_current_account(&config, &account_id).await?;
    validate_action_response(&response, "removed")
}

async fn require_current_account(
    config: &crate::ApiConfig,
    expected_account_id: &str,
) -> Result<(), ApiError> {
    let response = request_json(config, Method::GET, "auth/me", None).await?;
    let actual_account_id = response
        .get("user")
        .and_then(Value::as_object)
        .and_then(|user| user.get("id"))
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    let actual_account_id =
        validate_account_id(actual_account_id).map_err(|_| ApiError::response())?;
    if actual_account_id != expected_account_id {
        return Err(ApiError::validation(
            "The signed-in account changed. Reload account settings before continuing.",
        ));
    }
    Ok(())
}

fn validate_account_id(value: &str) -> Result<String, ApiError> {
    let bytes = value.as_bytes();
    if bytes.len() != 36
        || !bytes.iter().enumerate().all(|(index, byte)| match index {
            8 | 13 | 18 | 23 => *byte == b'-',
            _ => byte.is_ascii_hexdigit(),
        })
    {
        return Err(ApiError::validation("Account identifier is invalid."));
    }
    Ok(value.to_ascii_lowercase())
}

fn validate_profile_png(bytes: &[u8]) -> Result<(), ApiError> {
    const PNG_SIGNATURE: &[u8; 8] = b"\x89PNG\r\n\x1a\n";
    if bytes.len() < 24
        || bytes.len() > MAX_PROFILE_PHOTO_BYTES
        || &bytes[..8] != PNG_SIGNATURE
        || &bytes[12..16] != b"IHDR"
    {
        return Err(ApiError::validation(
            "Choose a normalized PNG no larger than 512 KiB.",
        ));
    }
    let width = u32::from_be_bytes(bytes[16..20].try_into().map_err(|_| ApiError::response())?);
    let height = u32::from_be_bytes(bytes[20..24].try_into().map_err(|_| ApiError::response())?);
    if width == 0 || height == 0 || width > 512 || height > 512 {
        return Err(ApiError::validation(
            "Choose a normalized PNG no larger than 512 by 512 pixels.",
        ));
    }
    Ok(())
}

fn validate_action_response(bytes: &[u8], action: &str) -> Result<Value, ApiError> {
    let value: Value = serde_json::from_slice(bytes).map_err(|_| ApiError::response())?;
    let response = value.as_object().ok_or_else(ApiError::response)?;
    if response.len() != 1 || response.get(action).and_then(Value::as_bool) != Some(true) {
        return Err(ApiError::response());
    }
    Ok(if action == "saved" {
        json!({ "saved": true })
    } else {
        json!({ "removed": true })
    })
}
