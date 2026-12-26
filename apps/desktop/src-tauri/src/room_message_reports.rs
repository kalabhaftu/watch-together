use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use crate::room_message_report_contract::{
    normalize_details, valid_decision, valid_reason, validate_review_page, validate_review_result,
    validate_submission,
};
use crate::validation::validate_room_id;
use crate::{current_config, request_json, ApiError, DesktopApiState};

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_submit_room_message_report(
    room_id: String,
    message_id: String,
    reason: String,
    details: Option<String>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    validate_room_id(&message_id)
        .map_err(|_| ApiError::validation("Message identifier is invalid."))?;
    if !valid_reason(&reason) {
        return Err(ApiError::validation("Choose a valid report reason."));
    }
    let mut body = json!({ "reason": reason });
    if let Some(details) = details {
        if let Some(details) = normalize_details(&details)? {
            body["details"] = json!(details);
        }
    }
    let response = request_json(
        &current_config(&state)?,
        Method::POST,
        &format!("rooms/{room_id}/messages/{message_id}/reports"),
        Some(body),
    )
    .await?;
    validate_submission(response)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_list_room_message_reports(
    room_id: String,
    cursor: Option<String>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    let mut path = format!("rooms/{room_id}/message-reports?limit=50");
    if let Some(cursor) = cursor {
        validate_room_id(&cursor).map_err(|_| ApiError::validation("Report cursor is invalid."))?;
        path.push_str(&format!("&cursor={cursor}"));
    }
    let response = request_json(&current_config(&state)?, Method::GET, &path, None).await?;
    validate_review_page(response)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_review_room_message_report(
    room_id: String,
    report_id: String,
    status: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    validate_room_id(&report_id)
        .map_err(|_| ApiError::validation("Report identifier is invalid."))?;
    if !valid_decision(&status) {
        return Err(ApiError::validation("Choose a valid review decision."));
    }
    let response = request_json(
        &current_config(&state)?,
        Method::PATCH,
        &format!("rooms/{room_id}/message-reports/{report_id}"),
        Some(json!({ "status": status })),
    )
    .await?;
    validate_review_result(response, &report_id, &status)
}
