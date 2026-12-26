use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use crate::room_message_report_contract::{normalize_details, valid_status};
use crate::validation::validate_room_id;
use crate::{current_config, request_json, ApiError, DesktopApiState};

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_escalate_room_message_report(
    room_id: String,
    report_id: String,
    note: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    validate_room_id(&report_id)
        .map_err(|_| ApiError::validation("Report identifier is invalid."))?;
    let note = normalize_details(&note)?
        .ok_or_else(|| ApiError::validation("An escalation note is required."))?;
    let response = request_json(
        &current_config(&state)?,
        Method::POST,
        &format!("rooms/{room_id}/message-reports/{report_id}/escalate"),
        Some(json!({ "note": note })),
    )
    .await?;
    let object = response
        .as_object()
        .filter(|object| object.len() == 2)
        .ok_or_else(ApiError::response)?;
    if !object
        .get("reportId")
        .and_then(Value::as_str)
        .is_some_and(|id| id.eq_ignore_ascii_case(&report_id))
        || !object
            .get("status")
            .and_then(Value::as_str)
            .is_some_and(valid_status)
    {
        return Err(ApiError::response());
    }
    Ok(response)
}
