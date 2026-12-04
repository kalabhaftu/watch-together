use reqwest::Method;
use serde_json::json;
use tauri::State;

use crate::api_transport::request_no_content_json;
use crate::room_chat_typing_contract::is_valid_uuid;
use crate::{current_config, ApiError, DesktopApiState};

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_set_room_chat_typing(
    room_id: String,
    is_typing: bool,
    state: State<'_, DesktopApiState>,
) -> Result<(), ApiError> {
    if !is_valid_uuid(&room_id) {
        return Err(ApiError::validation("A valid UUID is required."));
    }
    request_no_content_json(
        &current_config(&state)?,
        Method::POST,
        &format!("rooms/{room_id}/chat/typing"),
        json!({ "isTyping": is_typing }),
    )
    .await
}
