use std::time::Duration;

use super::{map_request_error, ApiConfig, ApiError};

const EVENT_STREAM_TIMEOUT: Duration = Duration::from_secs(16 * 60);

pub(crate) async fn open_event_stream(
    config: &ApiConfig,
    path: &str,
) -> Result<reqwest::Response, ApiError> {
    let url = config
        .base_url
        .join(path)
        .map_err(|_| ApiError::internal())?;
    let response = config
        .client
        .get(url)
        .header(reqwest::header::ACCEPT, "text/event-stream")
        .timeout(EVENT_STREAM_TIMEOUT)
        .send()
        .await
        .map_err(map_request_error)?;
    if !response.status().is_success() {
        return Err(ApiError::http(response.status()));
    }
    let is_event_stream = response
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        .is_some_and(|value| value.starts_with("text/event-stream"));
    if !is_event_stream {
        return Err(ApiError::response());
    }
    Ok(response)
}
