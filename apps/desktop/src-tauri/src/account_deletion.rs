use serde_json::json;
use tauri::State;

use crate::{current_config, request_account_deletion, validate_text, ApiError, DesktopApiState};

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_delete_account(
    current_password: String,
    confirmation: String,
    state: State<'_, DesktopApiState>,
) -> Result<(), ApiError> {
    state.private_playback.revoke();
    state.shared_browser_bridge.revoke();
    validate_text(
        &current_password,
        1,
        1_024,
        "Current password is required and must be at most 1,024 UTF-8 bytes.",
    )?;
    if confirmation != "DELETE" {
        return Err(ApiError::validation("Confirmation must be exactly DELETE."));
    }

    request_account_deletion(
        &current_config(&state)?,
        json!({
            "currentPassword": current_password,
            "confirmation": confirmation,
        }),
    )
    .await
}
