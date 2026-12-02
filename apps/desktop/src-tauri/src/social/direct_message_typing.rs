use std::sync::{Arc, Mutex};

use reqwest::Method;
use serde_json::{json, Value};
use tauri::{async_runtime::JoinHandle, AppHandle, Emitter, State};

use crate::api_transport::{open_event_stream, ApiConfig};
use crate::validation::validate_room_id;
use crate::{current_config, request_no_content, ApiError, DesktopApiState};

const MAX_SSE_PENDING_BYTES: usize = 4_096;
const MAX_SSE_DATA_BYTES: usize = 512;

#[derive(Default)]
pub(crate) struct DirectMessageTypingRuntime {
    current: Arc<Mutex<TypingStreamState>>,
}

#[derive(Default)]
struct TypingStreamState {
    generation: u64,
    conversation_id: Option<String>,
    stream_id: Option<String>,
    task: Option<JoinHandle<()>>,
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_set_direct_message_typing(
    conversation_id: String,
    is_typing: bool,
    state: State<'_, DesktopApiState>,
) -> Result<(), ApiError> {
    validate_room_id(&conversation_id)?;
    request_no_content(
        &current_config(&state)?,
        Method::POST,
        &format!("direct-messages/conversations/{conversation_id}/typing"),
        Some(json!({ "isTyping": is_typing })),
    )
    .await
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_start_direct_message_typing_stream(
    conversation_id: String,
    stream_id: String,
    app: AppHandle,
    state: State<'_, DesktopApiState>,
    runtime: State<'_, DirectMessageTypingRuntime>,
) -> Result<(), ApiError> {
    validate_room_id(&conversation_id)?;
    validate_room_id(&stream_id)?;
    let config = current_config(&state)?;
    let generation = runtime.begin(&conversation_id, &stream_id);
    let path = format!("direct-messages/conversations/{conversation_id}/events");
    let current = Arc::clone(&runtime.current);
    runtime.set_task(
        &conversation_id,
        &stream_id,
        generation,
        tauri::async_runtime::spawn(run_typing_stream(
            config,
            path,
            conversation_id,
            stream_id,
            generation,
            app,
            current,
        )),
    );
    Ok(())
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) fn desktop_stop_direct_message_typing_stream(
    conversation_id: String,
    stream_id: String,
    runtime: State<'_, DirectMessageTypingRuntime>,
) -> Result<(), ApiError> {
    validate_room_id(&conversation_id)?;
    validate_room_id(&stream_id)?;
    runtime.stop(&conversation_id, &stream_id);
    Ok(())
}

impl DirectMessageTypingRuntime {
    fn begin(&self, conversation_id: &str, stream_id: &str) -> u64 {
        let mut state = self
            .current
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        state.generation = state.generation.wrapping_add(1);
        if let Some(task) = state.task.take() {
            task.abort();
        }
        state.conversation_id = Some(conversation_id.to_owned());
        state.stream_id = Some(stream_id.to_owned());
        state.generation
    }

    fn set_task(
        &self,
        conversation_id: &str,
        stream_id: &str,
        generation: u64,
        task: JoinHandle<()>,
    ) {
        let mut state = self
            .current
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        if state.generation == generation
            && state.conversation_id.as_deref() == Some(conversation_id)
            && state.stream_id.as_deref() == Some(stream_id)
        {
            state.task = Some(task);
        } else {
            task.abort();
        }
    }

    fn clear_if_current(
        current: &Mutex<TypingStreamState>,
        conversation_id: &str,
        stream_id: &str,
        generation: u64,
    ) {
        let mut state = current.lock().unwrap_or_else(|error| error.into_inner());
        if state.generation == generation
            && state.conversation_id.as_deref() == Some(conversation_id)
            && state.stream_id.as_deref() == Some(stream_id)
        {
            state.generation = state.generation.wrapping_add(1);
            state.conversation_id = None;
            state.stream_id = None;
            state.task = None;
        }
    }

    fn stop(&self, conversation_id: &str, stream_id: &str) {
        let mut state = self
            .current
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        if state.conversation_id.as_deref() != Some(conversation_id)
            || state.stream_id.as_deref() != Some(stream_id)
        {
            return;
        }
        state.generation = state.generation.wrapping_add(1);
        state.conversation_id = None;
        state.stream_id = None;
        if let Some(task) = state.task.take() {
            task.abort();
        }
    }
}

fn is_current(
    current: &Mutex<TypingStreamState>,
    conversation_id: &str,
    stream_id: &str,
    generation: u64,
) -> bool {
    let state = current.lock().unwrap_or_else(|error| error.into_inner());
    state.generation == generation
        && state.conversation_id.as_deref() == Some(conversation_id)
        && state.stream_id.as_deref() == Some(stream_id)
}

async fn run_typing_stream(
    config: ApiConfig,
    path: String,
    conversation_id: String,
    stream_id: String,
    generation: u64,
    app: AppHandle,
    current: Arc<Mutex<TypingStreamState>>,
) {
    let mut response = match open_event_stream(&config, &path).await {
        Ok(response) => response,
        Err(error) => {
            if is_current(&current, &conversation_id, &stream_id, generation) {
                let event = if matches!(error.status, Some(401 | 403 | 404)) {
                    "desktop-direct-message-typing-revoked"
                } else {
                    "desktop-direct-message-typing-disconnected"
                };
                let _ = app.emit(
                    event,
                    json!({ "conversationId": conversation_id, "streamId": stream_id }),
                );
            }
            DirectMessageTypingRuntime::clear_if_current(
                &current,
                &conversation_id,
                &stream_id,
                generation,
            );
            return;
        }
    };
    let mut pending = Vec::new();
    let mut access_revoked = false;
    loop {
        let chunk = match response.chunk().await {
            Ok(Some(chunk)) => chunk,
            Ok(None) | Err(_) => break,
        };
        if pending.len().saturating_add(chunk.len()) > MAX_SSE_PENDING_BYTES {
            break;
        }
        pending.extend_from_slice(&chunk);
        while let Some(end) = find_frame_end(&pending) {
            let frame: Vec<u8> = pending.drain(..end + 2).collect();
            if frame.len() > MAX_SSE_PENDING_BYTES {
                pending.clear();
                break;
            }
            match parse_sse_frame(&frame) {
                Some((event, data)) if event == "typing" => {
                    if let Ok(value) = serde_json::from_str::<Value>(&data) {
                        if is_current(&current, &conversation_id, &stream_id, generation)
                            && validate_typing_event(&value).is_ok()
                        {
                            let _ = app.emit(
                                "desktop-direct-message-typing",
                                json!({
                                    "conversationId": conversation_id,
                                    "streamId": stream_id,
                                    "event": value,
                                }),
                            );
                        }
                    }
                }
                Some((event, _)) if event == "access-revoked" => {
                    if is_current(&current, &conversation_id, &stream_id, generation) {
                        let _ = app.emit(
                            "desktop-direct-message-typing-revoked",
                            json!({ "conversationId": conversation_id, "streamId": stream_id }),
                        );
                    }
                    access_revoked = true;
                    break;
                }
                _ => {}
            }
            if access_revoked {
                break;
            }
        }
        if access_revoked || pending.len() > MAX_SSE_PENDING_BYTES {
            break;
        }
    }
    if !access_revoked && is_current(&current, &conversation_id, &stream_id, generation) {
        let _ = app.emit(
            "desktop-direct-message-typing-disconnected",
            json!({ "conversationId": conversation_id, "streamId": stream_id }),
        );
    }
    DirectMessageTypingRuntime::clear_if_current(
        &current,
        &conversation_id,
        &stream_id,
        generation,
    );
}

fn find_frame_end(bytes: &[u8]) -> Option<usize> {
    bytes.windows(2).position(|window| window == b"\n\n")
}

fn parse_sse_frame(frame: &[u8]) -> Option<(String, String)> {
    let frame = std::str::from_utf8(frame).ok()?;
    let mut event = None;
    let mut data = None;
    for raw_line in frame.split('\n') {
        let line = raw_line.strip_suffix('\r').unwrap_or(raw_line);
        if line.is_empty() || line.starts_with(':') {
            continue;
        }
        let (field, value) = line.split_once(':')?;
        let value = value.strip_prefix(' ').unwrap_or(value);
        match field {
            "event" if event.is_none() && value.len() <= 64 => event = Some(value.to_owned()),
            "data" if data.is_none() && value.len() <= MAX_SSE_DATA_BYTES => {
                data = Some(value.to_owned())
            }
            _ => return None,
        }
    }
    Some((event?, data?))
}

fn validate_typing_event(value: &Value) -> Result<(), ApiError> {
    let event = value.as_object().ok_or_else(ApiError::response)?;
    if event.len() != 4 {
        return Err(ApiError::response());
    }
    let user_id = event
        .get("userId")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_room_id(user_id).map_err(|_| ApiError::response())?;
    let username = event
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
    let display_name = event
        .get("displayName")
        .and_then(Value::as_str)
        .filter(|value| !value.is_empty() && value.encode_utf16().count() <= 50)
        .ok_or_else(ApiError::response)?;
    let _display_name = display_name;
    if event.get("isTyping").and_then(Value::as_bool).is_none() {
        return Err(ApiError::response());
    }
    Ok(())
}
