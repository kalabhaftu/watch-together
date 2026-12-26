use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use crate::screening_response::{screening_list, screening_result};
use crate::validation::{valid_utc_timestamp, validate_media_title, validate_room_id};
use crate::{current_config, request_json, ApiError, DesktopApiState};

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_list_room_screenings(
    room_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    let result = request_json(
        &current_config(&state)?,
        Method::GET,
        &format!("rooms/{room_id}/screenings"),
        None,
    )
    .await?;
    screening_list(result, &room_id)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_create_room_screening(
    room_id: String,
    title: String,
    starts_at: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    validate_media_title(&title)?;
    if !valid_utc_timestamp(&starts_at) {
        return Err(ApiError::validation("Choose a valid UTC start time."));
    }
    let result = request_json(
        &current_config(&state)?,
        Method::POST,
        &format!("rooms/{room_id}/screenings"),
        Some(json!({ "title": title, "startsAt": starts_at })),
    )
    .await?;
    screening_result(result, &room_id, None, "scheduled")
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_respond_room_screening(
    room_id: String,
    screening_id: String,
    response: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    validate_room_id(&screening_id)
        .map_err(|_| ApiError::validation("Screening identifier is invalid."))?;
    if !matches!(response.as_str(), "going" | "maybe" | "declined") {
        return Err(ApiError::validation("Choose a valid RSVP."));
    }
    let result = request_json(
        &current_config(&state)?,
        Method::PUT,
        &format!("rooms/{room_id}/screenings/{screening_id}/rsvp"),
        Some(json!({ "response": response })),
    )
    .await?;
    screening_result(result, &room_id, Some(&screening_id), "scheduled")
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_cancel_room_screening(
    room_id: String,
    screening_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    validate_room_id(&screening_id)
        .map_err(|_| ApiError::validation("Screening identifier is invalid."))?;
    let result = request_json(
        &current_config(&state)?,
        Method::DELETE,
        &format!("rooms/{room_id}/screenings/{screening_id}"),
        None,
    )
    .await?;
    screening_result(result, &room_id, Some(&screening_id), "cancelled")
}
