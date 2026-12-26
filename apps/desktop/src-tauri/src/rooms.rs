use reqwest::Method;
use serde::Deserialize;
use serde_json::{json, Value};
use tauri::State;

use crate::room_access::room_locked_state;
use crate::room_favorites::validate_room_list;
use crate::validation::validate_room_id;
use crate::{
    current_config, request_empty, request_json, validate_media_title, validate_media_url,
    validate_text, ApiError, DesktopApiState,
};

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_list_rooms(
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    let rooms = request_json(&current_config(&state)?, Method::GET, "rooms", None).await?;
    validate_room_list(&rooms)?;
    Ok(rooms)
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(super) struct InitialRoomSource {
    source_url: String,
    title: Option<String>,
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_create_room(
    name: String,
    initial_source: Option<InitialRoomSource>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_text(
        &name,
        1,
        320,
        "Room name is required and must be at most 320 UTF-8 bytes.",
    )?;
    let mut body = json!({ "name": name });
    if let Some(source) = initial_source {
        let source_url = validate_media_url(&source.source_url)?;
        let mut initial = json!({ "sourceUrl": source_url });
        if let Some(title) = source.title {
            validate_media_title(&title)?;
            initial["title"] = Value::String(title);
        }
        body["initialSource"] = initial;
    }
    request_json(&current_config(&state)?, Method::POST, "rooms", Some(body)).await
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_room_detail(
    room_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    let result = request_json(
        &current_config(&state)?,
        Method::GET,
        &format!("rooms/{room_id}"),
        None,
    )
    .await?;
    room_locked_state(&result, &room_id, None)?;
    Ok(result)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_leave_room(
    room_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    request_empty(
        &current_config(&state)?,
        Method::POST,
        &format!("rooms/{room_id}/leave"),
    )
    .await?;
    Ok(Value::Null)
}
