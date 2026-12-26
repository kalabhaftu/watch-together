use std::collections::HashSet;

use reqwest::Method;
use serde_json::Value;
use tauri::State;

use crate::{current_config, discovery, request_json, ApiError, DesktopApiState};

fn validate_media_type(media_type: &str) -> Result<(), ApiError> {
    if media_type != "movie" && media_type != "tv" {
        return Err(ApiError::validation("Media type must be movie or TV."));
    }
    Ok(())
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_discovery_genres(
    media_type: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_media_type(&media_type)?;
    let path = format!("discovery/genres?mediaType={media_type}");
    let result = request_json(&current_config(&state)?, Method::GET, &path, None).await?;
    validate_genres_response(result)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_browse_discovery_genre(
    media_type: String,
    genre_id: u32,
    page: u32,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_media_type(&media_type)?;
    discovery::validate_page(page)?;
    if genre_id == 0 || genre_id > i32::MAX as u32 {
        return Err(ApiError::validation("Genre identifier is invalid."));
    }
    let path = format!("discovery/browse?mediaType={media_type}&genreId={genre_id}&page={page}");
    let result = request_json(&current_config(&state)?, Method::GET, &path, None).await?;
    discovery::validate_page_response(result, page, Some(&media_type))
}

fn validate_genres_response(value: Value) -> Result<Value, ApiError> {
    let object = value.as_object().ok_or_else(ApiError::response)?;
    if object.len() != 2 || !object.contains_key("available") || !object.contains_key("genres") {
        return Err(ApiError::response());
    }
    let available = object
        .get("available")
        .and_then(Value::as_bool)
        .ok_or_else(ApiError::response)?;
    let genres = object
        .get("genres")
        .and_then(Value::as_array)
        .filter(|genres| genres.len() <= 30)
        .ok_or_else(ApiError::response)?;
    if !available && !genres.is_empty() {
        return Err(ApiError::response());
    }
    let mut ids = HashSet::new();
    for genre in genres {
        let genre = genre.as_object().ok_or_else(ApiError::response)?;
        if genre.len() != 2 || !genre.contains_key("id") || !genre.contains_key("name") {
            return Err(ApiError::response());
        }
        let id = genre
            .get("id")
            .and_then(Value::as_u64)
            .filter(|id| *id > 0 && *id <= i32::MAX as u64)
            .ok_or_else(ApiError::response)?;
        let name = genre
            .get("name")
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?;
        if !ids.insert(id)
            || name.is_empty()
            || name.trim() != name
            || name.encode_utf16().count() > 80
            || name.chars().any(char::is_control)
        {
            return Err(ApiError::response());
        }
    }
    Ok(value)
}
