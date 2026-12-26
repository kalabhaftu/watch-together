use reqwest::{Method, Url};
use serde_json::Value;
use tauri::State;

use super::youtube_search_response::validate_youtube_search_response;
use crate::validation::validate_room_id;
use crate::{current_config, request_json, ApiError, DesktopApiState};

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_search_youtube(
    room_id: String,
    query: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    let trimmed = query.trim();
    if query.encode_utf16().count() > 400
        || query.chars().any(|ch| ch <= '\u{1f}' || ch == '\u{7f}')
        || !(2..=100).contains(&trimmed.chars().count())
        || trimmed.len() > 400
    {
        return Err(ApiError::validation(
            "Enter 2 to 100 characters to search YouTube.",
        ));
    }
    // Encode the search text as a query parameter before joining it to the API origin.
    let mut encoded = Url::parse("https://localhost/").map_err(|_| ApiError::response())?;
    encoded.query_pairs_mut().append_pair("q", trimmed);
    let path = format!(
        "rooms/{room_id}/queue/youtube-search?{}",
        encoded.query().ok_or_else(ApiError::response)?
    );
    let result = request_json(&current_config(&state)?, Method::GET, &path, None).await?;
    validate_youtube_search_response(result)
}
