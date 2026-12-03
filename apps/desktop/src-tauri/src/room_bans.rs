use std::collections::HashSet;

use reqwest::Method;
use serde_json::Value;
use tauri::State;

use crate::validation::validate_room_id;
use crate::{
    current_config, request_json, request_no_content, valid_utc_timestamp, ApiError,
    DesktopApiState,
};

const DEFAULT_PAGE_SIZE: u32 = 50;
const MAX_PAGE_SIZE: u32 = 50;

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_list_room_bans(
    room_id: String,
    limit: Option<u32>,
    cursor: Option<String>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    let limit = limit.unwrap_or(DEFAULT_PAGE_SIZE);
    if !(1..=MAX_PAGE_SIZE).contains(&limit) {
        return Err(ApiError::validation(
            "Room ban page size must be from 1 to 50.",
        ));
    }

    let mut path = format!("rooms/{room_id}/bans?limit={limit}");
    if let Some(cursor) = cursor {
        validate_room_id(&cursor)
            .map_err(|_| ApiError::validation("Room ban cursor is invalid."))?;
        path.push_str("&cursor=");
        path.push_str(&cursor);
    }

    let response = request_json(&current_config(&state)?, Method::GET, &path, None).await?;
    validate_room_ban_page(&response, limit)?;
    Ok(response)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_ban_room_member(
    room_id: String,
    user_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    validate_banned_user_id(&user_id)?;
    request_no_content(
        &current_config(&state)?,
        Method::POST,
        &format!("rooms/{room_id}/bans/{user_id}"),
    )
    .await?;
    Ok(Value::Null)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_unban_room_member(
    room_id: String,
    user_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    validate_banned_user_id(&user_id)?;
    request_no_content(
        &current_config(&state)?,
        Method::DELETE,
        &format!("rooms/{room_id}/bans/{user_id}"),
    )
    .await?;
    Ok(Value::Null)
}

fn validate_banned_user_id(value: &str) -> Result<(), ApiError> {
    validate_room_id(value).map_err(|_| ApiError::validation("Account identifier is invalid."))
}

fn validate_room_ban_page(value: &Value, maximum_bans: u32) -> Result<(), ApiError> {
    let page = value.as_object().ok_or_else(ApiError::response)?;
    if page.len() != 2 {
        return Err(ApiError::response());
    }

    let bans = page
        .get("bans")
        .and_then(Value::as_array)
        .filter(|bans| bans.len() <= maximum_bans as usize)
        .ok_or_else(ApiError::response)?;
    let mut seen_ids = HashSet::with_capacity(bans.len());
    for ban in bans {
        validate_room_ban(ban)?;
        let user_id = ban
            .get("userId")
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?;
        if !seen_ids.insert(user_id.to_ascii_lowercase()) {
            return Err(ApiError::response());
        }
    }

    match page.get("nextCursor") {
        Some(Value::Null) => Ok(()),
        Some(Value::String(cursor)) => validate_room_id(cursor).map_err(|_| ApiError::response()),
        _ => Err(ApiError::response()),
    }
}

fn validate_room_ban(value: &Value) -> Result<(), ApiError> {
    let ban = value.as_object().ok_or_else(ApiError::response)?;
    if ban.len() != 4 {
        return Err(ApiError::response());
    }

    let user_id = ban
        .get("userId")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_banned_user_id(user_id).map_err(|_| ApiError::response())?;

    let username = ban
        .get("username")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    if !(3..=24).contains(&username.len())
        || !username
            .bytes()
            .all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit() || byte == b'_')
    {
        return Err(ApiError::response());
    }

    let display_name = ban
        .get("displayName")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    let display_name_len = display_name.chars().count();
    if !(1..=50).contains(&display_name_len)
        || display_name.trim() != display_name
        || display_name.chars().any(char::is_control)
    {
        return Err(ApiError::response());
    }

    if !ban
        .get("bannedAt")
        .and_then(Value::as_str)
        .is_some_and(valid_utc_timestamp)
    {
        return Err(ApiError::response());
    }
    Ok(())
}
