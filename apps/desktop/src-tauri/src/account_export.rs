use std::time::Duration;

use reqwest::Method;
use serde_json::Value;
use tauri::State;

use crate::{current_config, request_json_with_limits, ApiError, DesktopApiState};

const ACCOUNT_EXPORT_MAX_BYTES: usize = 12 * 1024 * 1024;
const ACCOUNT_EXPORT_TIMEOUT: Duration = Duration::from_secs(65);

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_export_account_data(
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    request_json_with_limits(
        &current_config(&state)?,
        Method::GET,
        "auth/export/v10",
        None,
        ACCOUNT_EXPORT_MAX_BYTES,
        ACCOUNT_EXPORT_TIMEOUT,
    )
    .await
}
