use reqwest::{Method, StatusCode};
use serde_json::{json, Value};
use tauri::State;

use crate::api_transport::configure_api;
use crate::validation::validate_api_origin;
use crate::{current_config, request_json, ApiError, DesktopApiState};

#[tauri::command(rename_all = "camelCase")]
pub(super) fn desktop_set_api_url(
    base_url: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    let base_url = validate_api_origin(&base_url)?;
    let display_origin = configure_api(&state, base_url)?;
    Ok(json!({ "baseUrl": display_origin }))
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_check_api(
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    let config = current_config(&state)?;
    request_json(&config, Method::GET, "health/live", None).await?;

    let ready = match request_json(&config, Method::GET, "health/ready", None).await {
        Ok(_) => true,
        Err(error) if error.status == Some(StatusCode::SERVICE_UNAVAILABLE.as_u16()) => false,
        Err(error) => return Err(error),
    };

    Ok(json!({ "live": true, "ready": ready }))
}
