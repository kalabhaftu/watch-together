use std::{
    sync::{Arc, Mutex},
    time::Duration,
};

use reqwest::{cookie::Jar, redirect::Policy, Client, Method, StatusCode, Url};
use serde::Serialize;
use serde_json::{json, Value};
use tauri::State;

const REQUEST_TIMEOUT: Duration = Duration::from_secs(10);
const CONNECT_TIMEOUT: Duration = Duration::from_secs(4);
const MAX_RESPONSE_BYTES: usize = 1_048_576;

#[derive(Clone)]
struct ApiConfig {
    base_url: Url,
    client: Client,
}

#[derive(Default)]
struct DesktopApiState {
    config: Mutex<Option<ApiConfig>>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct ApiError {
    code: &'static str,
    message: &'static str,
    status: Option<u16>,
}

impl ApiError {
    fn configuration_required() -> Self {
        Self {
            code: "api_not_configured",
            message: "Set the API origin before making a request.",
            status: None,
        }
    }

    fn invalid_url() -> Self {
        Self {
            code: "invalid_api_origin",
            message: "Use an HTTPS API origin without credentials, path, query, or fragment.",
            status: None,
        }
    }

    fn validation(message: &'static str) -> Self {
        Self {
            code: "invalid_argument",
            message,
            status: None,
        }
    }

    fn network() -> Self {
        Self {
            code: "network_error",
            message: "The API could not be reached.",
            status: None,
        }
    }

    fn timeout() -> Self {
        Self {
            code: "request_timeout",
            message: "The API request timed out.",
            status: None,
        }
    }

    fn response() -> Self {
        Self {
            code: "invalid_api_response",
            message: "The API returned an invalid or oversized response.",
            status: None,
        }
    }

    fn internal() -> Self {
        Self {
            code: "desktop_api_error",
            message: "The desktop API client could not complete the request.",
            status: None,
        }
    }

    fn http(status: StatusCode) -> Self {
        let code = match status {
            StatusCode::BAD_REQUEST => "bad_request",
            StatusCode::UNAUTHORIZED => "unauthorized",
            StatusCode::FORBIDDEN => "forbidden",
            StatusCode::NOT_FOUND => "not_found",
            StatusCode::CONFLICT => "conflict",
            StatusCode::TOO_MANY_REQUESTS => "rate_limited",
            _ if status.is_server_error() => "api_unavailable",
            _ => "api_error",
        };
        let message = match status {
            StatusCode::BAD_REQUEST => "The API did not accept the request.",
            StatusCode::UNAUTHORIZED => "The account session or credentials were not accepted.",
            StatusCode::FORBIDDEN => "The API rejected this action.",
            StatusCode::NOT_FOUND => "The requested account, room, or invite was not found.",
            StatusCode::CONFLICT => "This action conflicts with current account or room limits.",
            StatusCode::TOO_MANY_REQUESTS => "Too many requests. Try again later.",
            _ if status.is_server_error() => "The API is temporarily unavailable.",
            _ => "The API could not complete the request.",
        };
        Self {
            code,
            message,
            status: Some(status.as_u16()),
        }
    }

    fn username_unavailable() -> Self {
        Self {
            code: "username_unavailable",
            message: "That username is unavailable.",
            status: Some(StatusCode::CONFLICT.as_u16()),
        }
    }
}

#[tauri::command(rename_all = "camelCase")]
fn desktop_runtime_info(app: tauri::AppHandle) -> String {
    format!(
        "Version {} · {} / {}",
        app.package_info().version,
        std::env::consts::OS,
        std::env::consts::ARCH,
    )
}

#[tauri::command(rename_all = "camelCase")]
fn desktop_set_api_url(
    base_url: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    let base_url = validate_api_origin(&base_url)?;
    let display_origin = base_url.as_str().trim_end_matches('/').to_owned();
    let mut config = state.config.lock().map_err(|_| ApiError::internal())?;
    if config
        .as_ref()
        .is_some_and(|current| current.base_url == base_url)
    {
        return Ok(json!({ "baseUrl": display_origin }));
    }

    let jar = Arc::new(Jar::default());
    let client = Client::builder()
        .cookie_provider(jar)
        .redirect(Policy::none())
        .connect_timeout(CONNECT_TIMEOUT)
        .timeout(REQUEST_TIMEOUT)
        .build()
        .map_err(|_| ApiError::internal())?;

    // Replacing the client also drops its in-memory cookie jar and any prior session.
    *config = Some(ApiConfig { base_url, client });
    Ok(json!({ "baseUrl": display_origin }))
}

#[tauri::command(rename_all = "camelCase")]
async fn desktop_check_api(state: State<'_, DesktopApiState>) -> Result<Value, ApiError> {
    let config = current_config(&state)?;
    request_json(&config, Method::GET, "health/live", None).await?;

    let ready = match request_json(&config, Method::GET, "health/ready", None).await {
        Ok(_) => true,
        Err(error) if error.status == Some(StatusCode::SERVICE_UNAVAILABLE.as_u16()) => false,
        Err(error) => return Err(error),
    };

    Ok(json!({ "live": true, "ready": ready }))
}

#[tauri::command(rename_all = "camelCase")]
async fn desktop_login(
    email: String,
    password: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_text(
        &email,
        1,
        320,
        "Email is required and must be at most 320 UTF-8 bytes.",
    )?;
    validate_text(
        &password,
        1,
        1_024,
        "Password is required and must be at most 1,024 UTF-8 bytes.",
    )?;
    request_json(
        &current_config(&state)?,
        Method::POST,
        "auth/login",
        Some(json!({ "email": email, "password": password })),
    )
    .await
}

#[tauri::command(rename_all = "camelCase")]
async fn desktop_register(
    email: String,
    password: String,
    username: String,
    display_name: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_text(
        &email,
        1,
        320,
        "Email is required and must be at most 320 UTF-8 bytes.",
    )?;
    validate_text(
        &password,
        1,
        1_024,
        "Password is required and must be at most 1,024 UTF-8 bytes.",
    )?;
    validate_text(
        &username,
        1,
        24,
        "Username is required and must be at most 24 UTF-8 bytes.",
    )?;
    validate_text(
        &display_name,
        1,
        200,
        "Display name is required and must be at most 200 UTF-8 bytes.",
    )?;
    request_json(
        &current_config(&state)?,
        Method::POST,
        "auth/register",
        Some(json!({
            "email": email,
            "password": password,
            "username": username,
            "displayName": display_name,
        })),
    )
    .await
}

#[tauri::command(rename_all = "camelCase")]
async fn desktop_update_profile(
    username: Option<String>,
    display_name: Option<String>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    if username.is_none() && display_name.is_none() {
        return Err(ApiError::validation(
            "Provide a username or display name to update.",
        ));
    }
    if let Some(username) = &username {
        validate_text(
            username,
            1,
            24,
            "Username is required and must be at most 24 UTF-8 bytes.",
        )?;
    }
    if let Some(display_name) = &display_name {
        validate_text(
            display_name,
            1,
            200,
            "Display name is required and must be at most 200 UTF-8 bytes.",
        )?;
    }

    let mut body = serde_json::Map::new();
    if let Some(username) = username {
        body.insert("username".into(), json!(username));
    }
    if let Some(display_name) = display_name {
        body.insert("displayName".into(), json!(display_name));
    }
    let result = request_json(
        &current_config(&state)?,
        Method::PATCH,
        "auth/profile",
        Some(Value::Object(body)),
    )
    .await;
    match result {
        Err(error) if error.status == Some(StatusCode::CONFLICT.as_u16()) => {
            Err(ApiError::username_unavailable())
        }
        response => response,
    }
}

#[tauri::command(rename_all = "camelCase")]
async fn desktop_me(state: State<'_, DesktopApiState>) -> Result<Value, ApiError> {
    let config = current_config(&state)?;
    match request_json(&config, Method::GET, "auth/me", None).await {
        Ok(user) => Ok(user),
        Err(error) if error.status == Some(StatusCode::UNAUTHORIZED.as_u16()) => {
            Ok(json!({ "user": null }))
        }
        Err(error) => Err(error),
    }
}

#[tauri::command(rename_all = "camelCase")]
async fn desktop_get_settings(state: State<'_, DesktopApiState>) -> Result<Value, ApiError> {
    let result = request_json(&current_config(&state)?, Method::GET, "auth/settings", None).await?;
    validate_presence_settings(result)
}

#[tauri::command(rename_all = "camelCase")]
async fn desktop_update_settings(
    show_presence_to_friends: bool,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    let result = request_json(
        &current_config(&state)?,
        Method::PATCH,
        "auth/settings",
        Some(json!({ "showPresenceToFriends": show_presence_to_friends })),
    )
    .await?;
    validate_presence_settings(result)
}

#[tauri::command(rename_all = "camelCase")]
async fn desktop_update_custom_status(
    custom_status: Option<String>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    if let Some(value) = custom_status.as_deref() {
        if value.trim().is_empty()
            || value.trim() != value
            || value.chars().count() > 80
            || value.chars().any(char::is_control)
        {
            return Err(ApiError::validation(
                "Custom status must be trimmed plain text up to 80 characters.",
            ));
        }
    }
    let result = request_json(
        &current_config(&state)?,
        Method::PATCH,
        "auth/settings",
        Some(json!({ "customStatus": custom_status })),
    )
    .await?;
    validate_presence_settings(result)
}

#[tauri::command(rename_all = "camelCase")]
async fn desktop_logout(state: State<'_, DesktopApiState>) -> Result<Value, ApiError> {
    request_empty(&current_config(&state)?, Method::POST, "auth/logout").await?;
    Ok(Value::Null)
}

#[tauri::command(rename_all = "camelCase")]
async fn desktop_list_rooms(state: State<'_, DesktopApiState>) -> Result<Value, ApiError> {
    request_json(&current_config(&state)?, Method::GET, "rooms", None).await
}

#[tauri::command(rename_all = "camelCase")]
async fn desktop_create_room(
    name: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_text(
        &name,
        1,
        320,
        "Room name is required and must be at most 320 UTF-8 bytes.",
    )?;
    request_json(
        &current_config(&state)?,
        Method::POST,
        "rooms",
        Some(json!({ "name": name })),
    )
    .await
}

#[tauri::command(rename_all = "camelCase")]
async fn desktop_room_detail(
    room_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    request_json(
        &current_config(&state)?,
        Method::GET,
        &format!("rooms/{room_id}"),
        None,
    )
    .await
}

#[tauri::command(rename_all = "camelCase")]
async fn desktop_get_playback(
    room_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    let result = request_json(
        &current_config(&state)?,
        Method::GET,
        &format!("rooms/{room_id}/playback"),
        None,
    )
    .await?;
    validate_playback_response(result, &room_id)
}

#[tauri::command(rename_all = "camelCase")]
async fn desktop_get_queue(
    room_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    let result = request_json(
        &current_config(&state)?,
        Method::GET,
        &format!("rooms/{room_id}/queue"),
        None,
    )
    .await?;
    validate_room_queue(result, &room_id)
}

#[tauri::command(rename_all = "camelCase")]
async fn desktop_control_playback(
    room_id: String,
    command: String,
    expected_revision: u64,
    source_url: Option<String>,
    title: Option<String>,
    position_ms: Option<u64>,
    playback_rate: Option<f64>,
    loop_value: Option<bool>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    validate_api_revision(expected_revision)?;
    let command_body = match command.as_str() {
        "load"
            if source_url.is_some()
                && title.is_some()
                && position_ms.is_none()
                && playback_rate.is_none()
                && loop_value.is_none() =>
        {
            let source_url = validate_media_url(source_url.as_deref().unwrap_or_default())?;
            let title = title.unwrap_or_default();
            validate_media_title(&title)?;
            json!({ "expectedRevision": expected_revision, "command": "load", "sourceUrl": source_url, "title": title })
        }
        "play" | "pause"
            if source_url.is_none()
                && title.is_none()
                && position_ms.is_none()
                && playback_rate.is_none()
                && loop_value.is_none() =>
        {
            json!({ "expectedRevision": expected_revision, "command": command })
        }
        "seek"
            if source_url.is_none()
                && title.is_none()
                && position_ms.is_some()
                && playback_rate.is_none()
                && loop_value.is_none() =>
        {
            let position_ms = position_ms.unwrap_or_default();
            if position_ms > 604_800_000 {
                return Err(ApiError::validation(
                    "Seek position must be within seven days.",
                ));
            }
            json!({ "expectedRevision": expected_revision, "command": "seek", "positionMs": position_ms })
        }
        "rate"
            if source_url.is_none()
                && title.is_none()
                && position_ms.is_none()
                && playback_rate.is_some()
                && loop_value.is_none() =>
        {
            let playback_rate = playback_rate.unwrap_or_default();
            if !playback_rate.is_finite() || !(0.25..=2.0).contains(&playback_rate) {
                return Err(ApiError::validation(
                    "Playback rate must be from 0.25 to 2.",
                ));
            }
            json!({ "expectedRevision": expected_revision, "command": "rate", "playbackRate": playback_rate })
        }
        "loop"
            if source_url.is_none()
                && title.is_none()
                && position_ms.is_none()
                && playback_rate.is_none()
                && loop_value.is_some() =>
        {
            json!({ "expectedRevision": expected_revision, "command": "loop", "loop": loop_value.unwrap_or_default() })
        }
        _ => return Err(ApiError::validation("Playback command is invalid.")),
    };

    let result = request_json(
        &current_config(&state)?,
        Method::POST,
        &format!("rooms/{room_id}/playback/command"),
        Some(command_body),
    )
    .await?;
    validate_playback_response(result, &room_id)
}

#[tauri::command(rename_all = "camelCase")]
async fn desktop_add_queue_item(
    room_id: String,
    source_url: String,
    title: Option<String>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    let source_url = validate_media_url(&source_url)?;
    let mut body = json!({ "sourceUrl": source_url });
    if let Some(title) = title.filter(|value| !value.trim().is_empty()) {
        validate_media_title(&title)?;
        body["title"] = Value::String(title);
    }
    let result = request_json(
        &current_config(&state)?,
        Method::POST,
        &format!("rooms/{room_id}/queue"),
        Some(body),
    )
    .await?;
    validate_queue_item_response(result, &room_id)
}

#[tauri::command(rename_all = "camelCase")]
async fn desktop_remove_queue_item(
    room_id: String,
    item_id: String,
    expected_revision: u64,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    validate_room_id(&item_id)?;
    validate_api_revision(expected_revision)?;
    let result = request_json(
        &current_config(&state)?,
        Method::POST,
        &format!("rooms/{room_id}/queue/{item_id}/remove"),
        Some(json!({ "expectedRevision": expected_revision })),
    )
    .await?;
    validate_room_queue(result, &room_id)
}

#[tauri::command(rename_all = "camelCase")]
async fn desktop_next_queue_item(
    room_id: String,
    expected_revision: u64,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    validate_api_revision(expected_revision)?;
    let result = request_json(
        &current_config(&state)?,
        Method::POST,
        &format!("rooms/{room_id}/queue/next"),
        Some(json!({ "expectedRevision": expected_revision })),
    )
    .await?;
    validate_playback_response(result, &room_id)
}

#[tauri::command(rename_all = "camelCase")]
async fn desktop_room_messages(
    room_id: String,
    cursor: Option<String>,
    after: Option<String>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    if cursor.is_some() && after.is_some() {
        return Err(ApiError::validation(
            "Use either a history cursor or a message update cursor, not both.",
        ));
    }
    let mut path = format!("rooms/{room_id}/messages?limit=50");
    if let Some(value) = cursor {
        validate_message_cursor(&value)?;
        path.push_str("&cursor=");
        path.push_str(&value);
    }
    if let Some(value) = after {
        validate_message_cursor(&value)?;
        path.push_str("&after=");
        path.push_str(&value);
    }

    let result = request_json(&current_config(&state)?, Method::GET, &path, None).await?;
    validate_message_page(result, &room_id)
}

#[tauri::command(rename_all = "camelCase")]
async fn desktop_post_room_message(
    room_id: String,
    content: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    validate_message_content(&content)?;
    let result = request_json(
        &current_config(&state)?,
        Method::POST,
        &format!("rooms/{room_id}/messages"),
        Some(json!({ "content": content })),
    )
    .await?;
    let message = result
        .get("message")
        .cloned()
        .ok_or_else(ApiError::response)?;
    validate_room_message(&message, &room_id)?;
    Ok(json!({ "message": message }))
}

#[tauri::command(rename_all = "camelCase")]
async fn desktop_list_friends(state: State<'_, DesktopApiState>) -> Result<Value, ApiError> {
    let result = request_json(&current_config(&state)?, Method::GET, "friends", None).await?;
    validate_friend_list(result)
}

#[tauri::command(rename_all = "camelCase")]
async fn desktop_list_blocks(state: State<'_, DesktopApiState>) -> Result<Value, ApiError> {
    let result = request_json(&current_config(&state)?, Method::GET, "blocks", None).await?;
    validate_block_list(result)
}

#[tauri::command(rename_all = "camelCase")]
async fn desktop_create_block(
    user_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&user_id)?;
    let result = request_json(
        &current_config(&state)?,
        Method::POST,
        "blocks",
        Some(json!({ "userId": user_id })),
    )
    .await?;
    validate_block_response(result, &user_id)
}

#[tauri::command(rename_all = "camelCase")]
async fn desktop_remove_block(
    user_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&user_id)?;
    let result = request_json(
        &current_config(&state)?,
        Method::DELETE,
        &format!("blocks/{user_id}"),
        None,
    )
    .await?;
    let object = result.as_object().ok_or_else(ApiError::response)?;
    if object.len() != 1 || object.get("removed").and_then(Value::as_bool) != Some(true) {
        return Err(ApiError::response());
    }
    Ok(result)
}

#[tauri::command(rename_all = "camelCase")]
async fn desktop_list_direct_conversations(
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    let result = request_json(
        &current_config(&state)?,
        Method::GET,
        "direct-messages/conversations",
        None,
    )
    .await?;
    validate_conversation_list(result)
}

#[tauri::command(rename_all = "camelCase")]
async fn desktop_open_direct_conversation(
    user_id: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&user_id)?;
    let result = request_json(
        &current_config(&state)?,
        Method::POST,
        "direct-messages/conversations",
        Some(json!({ "userId": user_id })),
    )
    .await?;
    validate_conversation_response(result)
}

#[tauri::command(rename_all = "camelCase")]
async fn desktop_direct_message_page(
    conversation_id: String,
    limit: u32,
    cursor: Option<String>,
    after: Option<String>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&conversation_id)?;
    if !(1..=50).contains(&limit) {
        return Err(ApiError::validation(
            "Message page size must be from 1 to 50.",
        ));
    }
    if cursor.is_some() && after.is_some() {
        return Err(ApiError::validation(
            "Use either a history cursor or a message update cursor, not both.",
        ));
    }
    let mut path =
        format!("direct-messages/conversations/{conversation_id}/messages?limit={limit}");
    if let Some(value) = cursor {
        validate_message_cursor(&value)?;
        path.push_str("&cursor=");
        path.push_str(&value);
    }
    if let Some(value) = after {
        validate_message_cursor(&value)?;
        path.push_str("&after=");
        path.push_str(&value);
    }
    let result = request_json(&current_config(&state)?, Method::GET, &path, None).await?;
    validate_direct_message_page(result, &conversation_id)
}

#[tauri::command(rename_all = "camelCase")]
async fn desktop_post_direct_message(
    conversation_id: String,
    content: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&conversation_id)?;
    validate_message_content(&content)?;
    let result = request_json(
        &current_config(&state)?,
        Method::POST,
        &format!("direct-messages/conversations/{conversation_id}/messages"),
        Some(json!({ "content": content })),
    )
    .await?;
    let object = result.as_object().ok_or_else(ApiError::response)?;
    if object.len() != 1 {
        return Err(ApiError::response());
    }
    let message = object.get("message").ok_or_else(ApiError::response)?;
    validate_direct_message(message, &conversation_id)?;
    Ok(result)
}

#[tauri::command(rename_all = "camelCase")]
async fn desktop_create_invite(
    room_id: String,
    expires_in_minutes: Option<u32>,
    max_uses: Option<u32>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    if expires_in_minutes.is_some_and(|value| !(1..=10_080).contains(&value)) {
        return Err(ApiError::validation(
            "Invite expiry must be from 1 minute to 7 days.",
        ));
    }
    if max_uses.is_some_and(|value| !(1..=50).contains(&value)) {
        return Err(ApiError::validation(
            "Invite use limit must be from 1 to 50.",
        ));
    }

    let mut body = serde_json::Map::new();
    if let Some(value) = expires_in_minutes {
        body.insert("expiresInMinutes".into(), json!(value));
    }
    if let Some(value) = max_uses {
        body.insert("maxUses".into(), json!(value));
    }
    request_json(
        &current_config(&state)?,
        Method::POST,
        &format!("rooms/{room_id}/invites"),
        Some(Value::Object(body)),
    )
    .await
}

#[tauri::command(rename_all = "camelCase")]
async fn desktop_join_invite(
    token: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    if token.len() != 43
        || !token
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'_' || byte == b'-')
    {
        return Err(ApiError::validation("Invite token is invalid."));
    }
    request_json(
        &current_config(&state)?,
        Method::POST,
        "rooms/join",
        Some(json!({ "token": token })),
    )
    .await
}

#[tauri::command(rename_all = "camelCase")]
async fn desktop_leave_room(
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

fn validate_api_origin(value: &str) -> Result<Url, ApiError> {
    if value.len() > 2_048 || value.trim() != value {
        return Err(ApiError::invalid_url());
    }
    let url = Url::parse(value).map_err(|_| ApiError::invalid_url())?;
    let after_scheme = value
        .split_once("://")
        .map(|(_, rest)| rest)
        .ok_or_else(ApiError::invalid_url)?;
    let suffix_start = after_scheme
        .find(|character| matches!(character, '/' | '?' | '#'))
        .unwrap_or(after_scheme.len());
    let raw_suffix = &after_scheme[suffix_start..];
    let is_local_http = cfg!(debug_assertions)
        && url.scheme() == "http"
        && matches!(
            url.host_str(),
            Some("localhost" | "127.0.0.1" | "::1" | "[::1]")
        );
    if (url.scheme() != "https" && !is_local_http)
        || !url.username().is_empty()
        || url.password().is_some()
        || url.query().is_some()
        || url.fragment().is_some()
        || !(raw_suffix.is_empty() || raw_suffix == "/")
        || url.path() != "/"
    {
        return Err(ApiError::invalid_url());
    }
    Ok(url)
}

fn validate_text(
    value: &str,
    minimum: usize,
    maximum: usize,
    message: &'static str,
) -> Result<(), ApiError> {
    if value.len() < minimum || value.len() > maximum {
        return Err(ApiError::validation(message));
    }
    Ok(())
}

fn validate_message_content(value: &str) -> Result<(), ApiError> {
    let characters = value.chars().count();
    if value.trim().is_empty() || value.contains('\0') || characters > 2_000 || value.len() > 8_000
    {
        return Err(ApiError::validation(
            "Messages must contain 1 to 2,000 characters.",
        ));
    }
    Ok(())
}

fn validate_message_cursor(value: &str) -> Result<(), ApiError> {
    if value.is_empty()
        || value.len() > 128
        || !value
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'_' || byte == b'-')
    {
        return Err(ApiError::validation("Message cursor is invalid."));
    }
    Ok(())
}

fn validate_message_page(value: Value, room_id: &str) -> Result<Value, ApiError> {
    let object = value.as_object().ok_or_else(ApiError::response)?;
    let messages = object
        .get("messages")
        .and_then(Value::as_array)
        .filter(|messages| messages.len() <= 50)
        .ok_or_else(ApiError::response)?;
    let next_cursor = object.get("nextCursor").ok_or_else(ApiError::response)?;
    if !next_cursor.is_null() {
        validate_message_cursor(next_cursor.as_str().ok_or_else(ApiError::response)?)
            .map_err(|_| ApiError::response())?;
    }
    validate_message_cursor(
        object
            .get("latestCursor")
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?,
    )
    .map_err(|_| ApiError::response())?;

    for message in messages {
        validate_room_message(message, room_id)?;
    }
    Ok(value)
}

fn validate_api_revision(value: u64) -> Result<(), ApiError> {
    if value > 2_147_483_646 {
        return Err(ApiError::validation("Revision is invalid."));
    }
    Ok(())
}

fn validate_media_url(value: &str) -> Result<String, ApiError> {
    if value.is_empty() || value.len() > 2_048 || value.chars().any(char::is_control) {
        return Err(ApiError::validation("Media URL must be a valid HTTPS URL."));
    }
    let url = Url::parse(value)
        .map_err(|_| ApiError::validation("Media URL must be a valid HTTPS URL."))?;
    let local_http = cfg!(debug_assertions)
        && url.scheme() == "http"
        && matches!(
            url.host_str(),
            Some("localhost" | "127.0.0.1" | "::1" | "[::1]")
        );
    if (url.scheme() != "https" && !local_http)
        || url.host_str().is_none_or(str::is_empty)
        || !url.username().is_empty()
        || url.password().is_some()
    {
        return Err(ApiError::validation(
            "Media URL must use HTTPS and cannot include credentials.",
        ));
    }
    Ok(url.to_string())
}

fn validate_media_title(value: &str) -> Result<(), ApiError> {
    if value.trim().is_empty()
        || value.chars().count() > 120
        || value.len() > 480
        || value.chars().any(char::is_control)
    {
        return Err(ApiError::validation("Title must be 1 to 120 characters."));
    }
    Ok(())
}

fn validate_playback_response(value: Value, expected_room_id: &str) -> Result<Value, ApiError> {
    let response = value.as_object().ok_or_else(ApiError::response)?;
    if response.len() != 2
        || !response
            .get("serverTime")
            .and_then(Value::as_str)
            .is_some_and(valid_utc_timestamp)
    {
        return Err(ApiError::response());
    }
    let playback = response.get("playback").ok_or_else(ApiError::response)?;
    if !playback.is_null() {
        validate_playback_snapshot(playback, expected_room_id)?;
    }
    Ok(value)
}

fn validate_playback_snapshot(value: &Value, expected_room_id: &str) -> Result<(), ApiError> {
    let playback = value.as_object().ok_or_else(ApiError::response)?;
    if playback.len() != 10 {
        return Err(ApiError::response());
    }
    let room_id = playback
        .get("roomId")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_room_id(room_id).map_err(|_| ApiError::response())?;
    if !room_id.eq_ignore_ascii_case(expected_room_id) {
        return Err(ApiError::response());
    }
    playback
        .get("revision")
        .and_then(Value::as_u64)
        .filter(|value| *value <= 2_147_483_646)
        .ok_or_else(ApiError::response)?;
    let source_url = playback
        .get("sourceUrl")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_media_url(source_url).map_err(|_| ApiError::response())?;
    let title = playback
        .get("title")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_media_title(title).map_err(|_| ApiError::response())?;
    playback
        .get("positionMs")
        .and_then(Value::as_u64)
        .filter(|value| *value <= 604_800_000)
        .ok_or_else(ApiError::response)?;
    playback
        .get("isPlaying")
        .and_then(Value::as_bool)
        .ok_or_else(ApiError::response)?;
    playback
        .get("playbackRate")
        .and_then(Value::as_f64)
        .filter(|value| value.is_finite() && (0.25..=2.0).contains(value))
        .ok_or_else(ApiError::response)?;
    playback
        .get("loop")
        .and_then(Value::as_bool)
        .ok_or_else(ApiError::response)?;
    let queue_item_id = playback
        .get("currentQueueItemId")
        .ok_or_else(ApiError::response)?;
    if !queue_item_id.is_null() {
        validate_room_id(queue_item_id.as_str().ok_or_else(ApiError::response)?)
            .map_err(|_| ApiError::response())?;
    }
    if !playback
        .get("updatedAt")
        .and_then(Value::as_str)
        .is_some_and(valid_utc_timestamp)
    {
        return Err(ApiError::response());
    }
    Ok(())
}

fn validate_room_queue(value: Value, expected_room_id: &str) -> Result<Value, ApiError> {
    let queue = value.as_object().ok_or_else(ApiError::response)?;
    if queue.len() != 3 {
        return Err(ApiError::response());
    }
    let items = queue
        .get("items")
        .and_then(Value::as_array)
        .filter(|items| items.len() <= 100)
        .ok_or_else(ApiError::response)?;
    queue
        .get("revision")
        .and_then(Value::as_u64)
        .filter(|value| *value <= 2_147_483_646)
        .ok_or_else(ApiError::response)?;
    let current_item = queue
        .get("currentQueueItemId")
        .ok_or_else(ApiError::response)?;
    if !current_item.is_null() {
        validate_room_id(current_item.as_str().ok_or_else(ApiError::response)?)
            .map_err(|_| ApiError::response())?;
    }
    for item in items {
        validate_queue_item(item, expected_room_id)?;
    }
    Ok(value)
}

fn validate_queue_item(value: &Value, expected_room_id: &str) -> Result<(), ApiError> {
    let item = value.as_object().ok_or_else(ApiError::response)?;
    if item.len() != 7 {
        return Err(ApiError::response());
    }
    for field in ["id", "addedByUserId"] {
        validate_room_id(
            item.get(field)
                .and_then(Value::as_str)
                .ok_or_else(ApiError::response)?,
        )
        .map_err(|_| ApiError::response())?;
    }
    let room_id = item
        .get("roomId")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_room_id(room_id).map_err(|_| ApiError::response())?;
    if !room_id.eq_ignore_ascii_case(expected_room_id) {
        return Err(ApiError::response());
    }
    validate_media_url(
        item.get("sourceUrl")
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?,
    )
    .map_err(|_| ApiError::response())?;
    validate_media_title(
        item.get("title")
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?,
    )
    .map_err(|_| ApiError::response())?;
    item.get("position")
        .and_then(Value::as_u64)
        .filter(|value| *value < 100)
        .ok_or_else(ApiError::response)?;
    if !item
        .get("addedAt")
        .and_then(Value::as_str)
        .is_some_and(valid_utc_timestamp)
    {
        return Err(ApiError::response());
    }
    Ok(())
}

fn validate_queue_item_response(value: Value, expected_room_id: &str) -> Result<Value, ApiError> {
    let response = value.as_object().ok_or_else(ApiError::response)?;
    if response.len() != 2 {
        return Err(ApiError::response());
    }
    validate_queue_item(
        response.get("item").ok_or_else(ApiError::response)?,
        expected_room_id,
    )?;
    response
        .get("revision")
        .and_then(Value::as_u64)
        .filter(|value| *value <= 2_147_483_646)
        .ok_or_else(ApiError::response)?;
    Ok(value)
}

fn validate_presence_settings(value: Value) -> Result<Value, ApiError> {
    let object = value.as_object().ok_or_else(ApiError::response)?;
    if object.len() != 1 {
        return Err(ApiError::response());
    }
    let settings = object
        .get("settings")
        .and_then(Value::as_object)
        .filter(|settings| settings.len() == 2)
        .ok_or_else(ApiError::response)?;
    if settings
        .get("showPresenceToFriends")
        .and_then(Value::as_bool)
        .is_none()
    {
        return Err(ApiError::response());
    }
    let custom_status = settings
        .get("customStatus")
        .ok_or_else(ApiError::response)?;
    if !custom_status.is_null()
        && !custom_status.as_str().is_some_and(|value| {
            !value.is_empty()
                && value.trim() == value
                && value.chars().count() <= 80
                && !value.chars().any(char::is_control)
        })
    {
        return Err(ApiError::response());
    }
    Ok(value)
}

fn validate_friend_list(value: Value) -> Result<Value, ApiError> {
    let object = value.as_object().ok_or_else(ApiError::response)?;
    if object.len() != 3 {
        return Err(ApiError::response());
    }
    let friends = object
        .get("friends")
        .and_then(Value::as_array)
        .filter(|friends| friends.len() <= 200)
        .ok_or_else(ApiError::response)?;
    let incoming = object
        .get("incomingRequests")
        .and_then(Value::as_array)
        .filter(|requests| requests.len() <= 100)
        .ok_or_else(ApiError::response)?;
    let outgoing = object
        .get("outgoingRequests")
        .and_then(Value::as_array)
        .filter(|requests| requests.len() <= 100)
        .ok_or_else(ApiError::response)?;
    for friend in friends {
        validate_friend(friend)?;
    }
    for request in incoming.iter().chain(outgoing) {
        validate_friend_request(request)?;
    }
    Ok(value)
}

fn validate_block_list(value: Value) -> Result<Value, ApiError> {
    let object = value.as_object().ok_or_else(ApiError::response)?;
    if object.len() != 1 {
        return Err(ApiError::response());
    }
    let blocks = object
        .get("blocks")
        .and_then(Value::as_array)
        .ok_or_else(ApiError::response)?;
    for block in blocks {
        validate_block(block)?;
    }
    Ok(value)
}

fn validate_block_response(value: Value, expected_user_id: &str) -> Result<Value, ApiError> {
    let object = value.as_object().ok_or_else(ApiError::response)?;
    if object.len() != 1 {
        return Err(ApiError::response());
    }
    let block = object.get("block").ok_or_else(ApiError::response)?;
    validate_block(block)?;
    if !block
        .get("userId")
        .and_then(Value::as_str)
        .is_some_and(|user_id| user_id.eq_ignore_ascii_case(expected_user_id))
    {
        return Err(ApiError::response());
    }
    Ok(value)
}

fn validate_block(value: &Value) -> Result<(), ApiError> {
    let block = value.as_object().ok_or_else(ApiError::response)?;
    if block.len() != 4 {
        return Err(ApiError::response());
    }
    let user_id = block
        .get("userId")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_room_id(user_id).map_err(|_| ApiError::response())?;
    validate_profile_summary(&json!({
        "id": user_id,
        "username": block.get("username").and_then(Value::as_str).ok_or_else(ApiError::response)?,
        "displayName": block.get("displayName").and_then(Value::as_str).ok_or_else(ApiError::response)?,
    }))?;
    if !block
        .get("blockedAt")
        .and_then(Value::as_str)
        .is_some_and(valid_utc_timestamp)
    {
        return Err(ApiError::response());
    }
    Ok(())
}

fn validate_friend(value: &Value) -> Result<(), ApiError> {
    let friend = value.as_object().ok_or_else(ApiError::response)?;
    let expected_fields = if friend.contains_key("statusText") {
        6
    } else {
        5
    };
    if friend.len() != expected_fields {
        return Err(ApiError::response());
    }
    if let Some(status_text) = friend.get("statusText") {
        if !status_text.is_null()
            && !status_text.as_str().is_some_and(|value| {
                !value.is_empty()
                    && value.trim() == value
                    && value.chars().count() <= 80
                    && !value.chars().any(char::is_control)
            })
        {
            return Err(ApiError::response());
        }
    }
    validate_profile_summary(&json!({
        "id": friend.get("id").and_then(Value::as_str).ok_or_else(ApiError::response)?,
        "username": friend.get("username").and_then(Value::as_str).ok_or_else(ApiError::response)?,
        "displayName": friend.get("displayName").and_then(Value::as_str).ok_or_else(ApiError::response)?,
    }))?;
    let created_at = friend
        .get("createdAt")
        .and_then(Value::as_str)
        .filter(|value| valid_utc_timestamp(value))
        .ok_or_else(ApiError::response)?;
    let _created_at = created_at;
    let presence = friend
        .get("presence")
        .and_then(Value::as_object)
        .filter(|presence| presence.len() == 2)
        .ok_or_else(ApiError::response)?;
    let status = presence.get("status").and_then(Value::as_str);
    if !matches!(status, Some("online" | "offline")) {
        return Err(ApiError::response());
    }
    let last_seen = presence.get("lastSeenAt").ok_or_else(ApiError::response)?;
    if !last_seen.is_null() && !last_seen.as_str().is_some_and(valid_utc_timestamp) {
        return Err(ApiError::response());
    }
    Ok(())
}

fn validate_friend_request(value: &Value) -> Result<(), ApiError> {
    let request = value.as_object().ok_or_else(ApiError::response)?;
    if request.len() != 3 {
        return Err(ApiError::response());
    }
    let id = request
        .get("id")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_room_id(id).map_err(|_| ApiError::response())?;
    if !request
        .get("createdAt")
        .and_then(Value::as_str)
        .is_some_and(valid_utc_timestamp)
    {
        return Err(ApiError::response());
    }
    validate_profile_summary(request.get("user").ok_or_else(ApiError::response)?)
}

fn validate_profile_summary(value: &Value) -> Result<(), ApiError> {
    let profile = value.as_object().ok_or_else(ApiError::response)?;
    if profile.len() != 3 {
        return Err(ApiError::response());
    }
    let id = profile
        .get("id")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_room_id(id).map_err(|_| ApiError::response())?;
    let username = profile
        .get("username")
        .and_then(Value::as_str)
        .filter(|value| {
            (3..=24).contains(&value.len())
                && value
                    .bytes()
                    .all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit() || byte == b'_')
        })
        .ok_or_else(ApiError::response)?;
    let _username = username;
    let display_name = profile
        .get("displayName")
        .and_then(Value::as_str)
        .filter(|value| !value.trim().is_empty() && value.chars().count() <= 50)
        .ok_or_else(ApiError::response)?;
    let _display_name = display_name;
    Ok(())
}

fn validate_conversation_list(value: Value) -> Result<Value, ApiError> {
    let object = value.as_object().ok_or_else(ApiError::response)?;
    if object.len() != 1 {
        return Err(ApiError::response());
    }
    let conversations = object
        .get("conversations")
        .and_then(Value::as_array)
        .filter(|conversations| conversations.len() <= 200)
        .ok_or_else(ApiError::response)?;
    for conversation in conversations {
        validate_conversation(conversation)?;
    }
    Ok(value)
}

fn validate_conversation_response(value: Value) -> Result<Value, ApiError> {
    let object = value.as_object().ok_or_else(ApiError::response)?;
    if object.len() != 1 {
        return Err(ApiError::response());
    }
    validate_conversation(object.get("conversation").ok_or_else(ApiError::response)?)?;
    Ok(value)
}

fn validate_conversation(value: &Value) -> Result<(), ApiError> {
    let conversation = value.as_object().ok_or_else(ApiError::response)?;
    if conversation.len() != 3 {
        return Err(ApiError::response());
    }
    let id = conversation
        .get("id")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_room_id(id).map_err(|_| ApiError::response())?;
    validate_profile_summary(conversation.get("peer").ok_or_else(ApiError::response)?)?;
    let last_message = conversation
        .get("lastMessage")
        .ok_or_else(ApiError::response)?;
    if !last_message.is_null() {
        validate_last_direct_message(last_message)?;
    }
    Ok(())
}

fn validate_last_direct_message(value: &Value) -> Result<(), ApiError> {
    let message = value.as_object().ok_or_else(ApiError::response)?;
    if message.len() != 5 {
        return Err(ApiError::response());
    }
    let id = message
        .get("id")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_room_id(id).map_err(|_| ApiError::response())?;
    let sender_id = message
        .get("senderId")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_room_id(sender_id).map_err(|_| ApiError::response())?;
    let content = message
        .get("content")
        .and_then(Value::as_str)
        .filter(|content| {
            !content.contains('\0') && content.chars().count() <= 240 && content.len() <= 960
        })
        .ok_or_else(ApiError::response)?;
    let _content = content;
    if !message
        .get("createdAt")
        .and_then(Value::as_str)
        .is_some_and(valid_utc_timestamp)
        || !message
            .get("sequence")
            .and_then(Value::as_u64)
            .is_some_and(|sequence| sequence > 0 && sequence <= 9_007_199_254_740_991)
    {
        return Err(ApiError::response());
    }
    Ok(())
}

fn validate_direct_message_page(value: Value, conversation_id: &str) -> Result<Value, ApiError> {
    let object = value.as_object().ok_or_else(ApiError::response)?;
    if object.len() != 3 {
        return Err(ApiError::response());
    }
    let messages = object
        .get("messages")
        .and_then(Value::as_array)
        .filter(|messages| messages.len() <= 50)
        .ok_or_else(ApiError::response)?;
    let next_cursor = object.get("nextCursor").ok_or_else(ApiError::response)?;
    if !next_cursor.is_null() {
        validate_message_cursor(next_cursor.as_str().ok_or_else(ApiError::response)?)
            .map_err(|_| ApiError::response())?;
    }
    validate_message_cursor(
        object
            .get("latestCursor")
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?,
    )
    .map_err(|_| ApiError::response())?;
    for message in messages {
        validate_direct_message(message, conversation_id)?;
    }
    Ok(value)
}

fn validate_direct_message(value: &Value, expected_conversation_id: &str) -> Result<(), ApiError> {
    let message = value.as_object().ok_or_else(ApiError::response)?;
    if message.len() != 6 {
        return Err(ApiError::response());
    }
    let id = message
        .get("id")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_room_id(id).map_err(|_| ApiError::response())?;
    let conversation_id = message
        .get("conversationId")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    if !conversation_id.eq_ignore_ascii_case(expected_conversation_id) {
        return Err(ApiError::response());
    }
    validate_room_id(conversation_id).map_err(|_| ApiError::response())?;
    if !message
        .get("sequence")
        .and_then(Value::as_u64)
        .is_some_and(|sequence| sequence > 0 && sequence <= 9_007_199_254_740_991)
        || !message
            .get("createdAt")
            .and_then(Value::as_str)
            .is_some_and(valid_utc_timestamp)
    {
        return Err(ApiError::response());
    }
    validate_message_content(
        message
            .get("content")
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?,
    )
    .map_err(|_| ApiError::response())?;
    let sender = message
        .get("sender")
        .and_then(Value::as_object)
        .filter(|sender| sender.len() == 3)
        .ok_or_else(ApiError::response)?;
    let user_id = sender
        .get("userId")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_room_id(user_id).map_err(|_| ApiError::response())?;
    validate_profile_summary(&json!({
        "id": user_id,
        "username": sender.get("username").and_then(Value::as_str).ok_or_else(ApiError::response)?,
        "displayName": sender.get("displayName").and_then(Value::as_str).ok_or_else(ApiError::response)?,
    }))?;
    Ok(())
}

fn valid_utc_timestamp(value: &str) -> bool {
    (20..=40).contains(&value.len()) && value.contains('T') && value.ends_with('Z')
}

fn validate_room_message(value: &Value, expected_room_id: &str) -> Result<(), ApiError> {
    let message = value.as_object().ok_or_else(ApiError::response)?;
    let id = message
        .get("id")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_room_id(id).map_err(|_| ApiError::response())?;

    let room_id = message
        .get("roomId")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    if !room_id.eq_ignore_ascii_case(expected_room_id) {
        return Err(ApiError::response());
    }
    validate_room_id(room_id).map_err(|_| ApiError::response())?;

    let _sequence = message
        .get("sequence")
        .and_then(Value::as_u64)
        .filter(|sequence| *sequence > 0 && *sequence <= 9_007_199_254_740_991)
        .ok_or_else(ApiError::response)?;

    let content = message
        .get("content")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_message_content(content).map_err(|_| ApiError::response())?;

    let _created_at = message
        .get("createdAt")
        .and_then(Value::as_str)
        .filter(|value| value.len() <= 40 && value.contains('T') && value.ends_with('Z'))
        .ok_or_else(ApiError::response)?;

    let sender = message
        .get("sender")
        .and_then(Value::as_object)
        .ok_or_else(ApiError::response)?;
    let sender_id = sender
        .get("userId")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_room_id(sender_id).map_err(|_| ApiError::response())?;
    let _username = sender
        .get("username")
        .and_then(Value::as_str)
        .filter(|value| {
            (3..=24).contains(&value.len())
                && value
                    .bytes()
                    .all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit() || byte == b'_')
        })
        .ok_or_else(ApiError::response)?;
    let _display_name = sender
        .get("displayName")
        .and_then(Value::as_str)
        .filter(|value| !value.trim().is_empty() && value.chars().count() <= 50)
        .ok_or_else(ApiError::response)?;
    Ok(())
}

fn validate_room_id(value: &str) -> Result<(), ApiError> {
    let bytes = value.as_bytes();
    if bytes.len() != 36
        || !bytes.iter().enumerate().all(|(index, byte)| match index {
            8 | 13 | 18 | 23 => *byte == b'-',
            _ => byte.is_ascii_hexdigit(),
        })
    {
        return Err(ApiError::validation("Room identifier is invalid."));
    }
    Ok(())
}

fn current_config(state: &DesktopApiState) -> Result<ApiConfig, ApiError> {
    state
        .config
        .lock()
        .map_err(|_| ApiError::internal())?
        .clone()
        .ok_or_else(ApiError::configuration_required)
}

async fn request_json(
    config: &ApiConfig,
    method: Method,
    path: &str,
    body: Option<Value>,
) -> Result<Value, ApiError> {
    let url = config
        .base_url
        .join(path)
        .map_err(|_| ApiError::internal())?;
    let mut request = config
        .client
        .request(method, url)
        .header(reqwest::header::ACCEPT, "application/json");
    if let Some(body) = body {
        request = request.json(&body);
    }

    let response = request.send().await.map_err(map_request_error)?;
    if !response.status().is_success() {
        return Err(ApiError::http(response.status()));
    }
    if response.status() == StatusCode::NO_CONTENT {
        return Ok(Value::Null);
    }
    read_json_bounded(response).await
}

async fn request_empty(config: &ApiConfig, method: Method, path: &str) -> Result<(), ApiError> {
    let url = config
        .base_url
        .join(path)
        .map_err(|_| ApiError::internal())?;
    let response = config
        .client
        .request(method, url)
        .header(reqwest::header::ACCEPT, "application/json")
        .send()
        .await
        .map_err(map_request_error)?;
    if response.status().is_success() {
        Ok(())
    } else {
        Err(ApiError::http(response.status()))
    }
}

async fn read_json_bounded(mut response: reqwest::Response) -> Result<Value, ApiError> {
    if response
        .content_length()
        .is_some_and(|length| length > MAX_RESPONSE_BYTES as u64)
    {
        return Err(ApiError::response());
    }

    let mut bytes = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(map_request_error)? {
        if bytes.len().saturating_add(chunk.len()) > MAX_RESPONSE_BYTES {
            return Err(ApiError::response());
        }
        bytes.extend_from_slice(&chunk);
    }
    serde_json::from_slice(&bytes).map_err(|_| ApiError::response())
}

fn map_request_error(error: reqwest::Error) -> ApiError {
    if error.is_timeout() {
        ApiError::timeout()
    } else if error.is_connect() {
        ApiError::network()
    } else {
        ApiError::response()
    }
}

pub fn run() {
    tauri::Builder::default()
        .manage(DesktopApiState::default())
        .invoke_handler(tauri::generate_handler![
            desktop_runtime_info,
            desktop_set_api_url,
            desktop_check_api,
            desktop_login,
            desktop_register,
            desktop_update_profile,
            desktop_me,
            desktop_get_settings,
            desktop_update_settings,
            desktop_update_custom_status,
            desktop_logout,
            desktop_list_rooms,
            desktop_create_room,
            desktop_room_detail,
            desktop_get_playback,
            desktop_get_queue,
            desktop_control_playback,
            desktop_add_queue_item,
            desktop_remove_queue_item,
            desktop_next_queue_item,
            desktop_room_messages,
            desktop_post_room_message,
            desktop_list_friends,
            desktop_list_blocks,
            desktop_create_block,
            desktop_remove_block,
            desktop_list_direct_conversations,
            desktop_open_direct_conversation,
            desktop_direct_message_page,
            desktop_post_direct_message,
            desktop_create_invite,
            desktop_join_invite,
            desktop_leave_room,
        ])
        .run(tauri::generate_context!())
        .expect("failed to run the Watch desktop client");
}
