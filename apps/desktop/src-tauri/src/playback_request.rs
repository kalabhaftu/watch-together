use reqwest::Method;
use serde_json::Value;

use crate::validation::validate_room_id;
use crate::{request_json, ApiConfig, ApiError};

/// Replay only identified commands after a transient transport failure.
pub(super) async fn request_identified_playback(
    config: &ApiConfig,
    path: &str,
    mut body: Value,
    request_id: &str,
) -> Result<Value, ApiError> {
    validate_room_id(request_id)?;
    let bytes = request_id.as_bytes();
    if bytes[14] != b'4' || !matches!(bytes[19].to_ascii_lowercase(), b'8' | b'9' | b'a' | b'b') {
        return Err(ApiError::validation(
            "Playback request identifier is invalid.",
        ));
    }
    body["requestId"] = Value::String(request_id.to_ascii_lowercase());
    match request_json(config, Method::POST, path, Some(body.clone())).await {
        Err(error) if error.is_transient_request() => {
            request_json(config, Method::POST, path, Some(body)).await
        }
        result => result,
    }
}
