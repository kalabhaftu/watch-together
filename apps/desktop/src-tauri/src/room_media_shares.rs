use reqwest::{Method, Url};
use serde_json::Value;
use tauri::State;

use crate::media_library_download::ensure_current_account;
use crate::queue_response::validate_queue_item_response;
use crate::{current_config, request_json, validate_room_id, ApiError, DesktopApiState};

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_share_media_to_room(
    room_id: String,
    asset_id: String,
    expected_account_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    validate_room_id(&asset_id)?;
    validate_room_id(&expected_account_id)?;
    let room_id = room_id.to_ascii_lowercase();
    let asset_id = asset_id.to_ascii_lowercase();
    let account_id = expected_account_id.to_ascii_lowercase();
    let config = current_config(&state)?;
    ensure_current_account(&state, &config, &account_id).await?;
    let result = request_json(
        &config,
        Method::POST,
        &format!("rooms/{room_id}/queue/media-assets/{asset_id}"),
        None,
    )
    .await?;
    ensure_current_account(&state, &config, &account_id).await?;
    let result = validate_queue_item_response(result, &room_id)?;
    if !result
        .get("item")
        .and_then(|item| item.get("addedByUserId"))
        .and_then(Value::as_str)
        .is_some_and(|id| id.eq_ignore_ascii_case(&account_id))
    {
        return Err(ApiError::response());
    }
    let source = result
        .get("item")
        .and_then(|item| item.get("sourceUrl"))
        .and_then(Value::as_str)
        .and_then(|value| Url::parse(value).ok())
        .ok_or_else(ApiError::response)?;
    let base_path = format!("/api/room-media/{room_id}/{asset_id}");
    if source.query().is_some()
        || source.fragment().is_some()
        || !source.username().is_empty()
        || source.password().is_some()
        || !matches!(source.scheme(), "http" | "https")
        || (source.path() != format!("{base_path}/playback")
            && source.path() != format!("{base_path}/hls/master.m3u8"))
    {
        return Err(ApiError::response());
    }
    Ok(result)
}
