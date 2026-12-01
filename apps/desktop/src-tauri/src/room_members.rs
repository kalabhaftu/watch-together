use reqwest::Method;
use serde_json::Value;
use tauri::State;

use crate::validation::validate_room_id;
use crate::{current_config, request_no_content, ApiError, DesktopApiState};

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_remove_room_member(
    room_id: String,
    member_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    validate_member_id(&member_id)?;
    request_no_content(
        &current_config(&state)?,
        Method::DELETE,
        &format!("rooms/{room_id}/members/{member_id}"),
    )
    .await?;
    Ok(Value::Null)
}

fn validate_member_id(value: &str) -> Result<(), ApiError> {
    let bytes = value.as_bytes();
    if bytes.len() != 36
        || !bytes.iter().enumerate().all(|(index, byte)| match index {
            8 | 13 | 18 | 23 => *byte == b'-',
            _ => byte.is_ascii_hexdigit(),
        })
    {
        return Err(ApiError::validation("Member identifier is invalid."));
    }
    Ok(())
}
