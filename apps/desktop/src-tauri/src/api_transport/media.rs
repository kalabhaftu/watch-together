use reqwest::Method;
use serde_json::Value;
use std::time::Duration;

use super::{
    map_request_error, read_bytes_bounded, read_json_bounded, ApiConfig, ApiError,
    MAX_RESPONSE_BYTES, REQUEST_TIMEOUT,
};

const MEDIA_PART_REQUEST_TIMEOUT: Duration = Duration::from_secs(120);
const MEDIA_DOWNLOAD_TIMEOUT: Duration = Duration::from_secs(12 * 60 * 60);

pub(crate) async fn request_playback_range(
    config: &ApiConfig,
    asset_id: &str,
    content_type: &str,
    start: u64,
    end: u64,
    total: u64,
) -> Result<Vec<u8>, ApiError> {
    crate::validate_room_id(asset_id)?;
    request_video_range(
        config,
        &format!("media-library/{asset_id}/playback"),
        content_type,
        start,
        end,
        total,
    )
    .await
}

pub(crate) async fn request_room_playback_range(
    config: &ApiConfig,
    room_id: &str,
    asset_id: &str,
    content_type: &str,
    start: u64,
    end: u64,
    total: u64,
) -> Result<Vec<u8>, ApiError> {
    crate::validate_room_id(room_id)?;
    crate::validate_room_id(asset_id)?;
    request_video_range(
        config,
        &format!("room-media/{room_id}/{asset_id}/playback"),
        content_type,
        start,
        end,
        total,
    )
    .await
}

pub(crate) async fn request_room_playback_info(
    config: &ApiConfig,
    room_id: &str,
    asset_id: &str,
) -> Result<(&'static str, u64), ApiError> {
    crate::validate_room_id(room_id)?;
    crate::validate_room_id(asset_id)?;
    let url = config
        .base_url
        .join(&format!("room-media/{room_id}/{asset_id}/playback"))
        .map_err(|_| ApiError::internal())?;
    let response = config
        .client
        .get(url)
        .timeout(Duration::from_secs(20))
        .header(reqwest::header::RANGE, "bytes=0-0")
        .send()
        .await
        .map_err(map_request_error)?;
    if !response.status().is_success() {
        return Err(ApiError::http(response.status()));
    }
    let content_type = match response
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
    {
        Some("video/mp4") => "video/mp4",
        Some("video/webm") => "video/webm",
        _ => return Err(ApiError::response()),
    };
    let total = response
        .headers()
        .get(reqwest::header::CONTENT_RANGE)
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.strip_prefix("bytes 0-0/"))
        .and_then(|v| v.parse::<u64>().ok())
        .filter(|v| *v > 0 && *v <= 2 * 1024 * 1024 * 1024)
        .ok_or_else(ApiError::response)?;
    if response.status() != reqwest::StatusCode::PARTIAL_CONTENT
        || response.content_length() != Some(1)
    {
        return Err(ApiError::response());
    }
    Ok((content_type, total))
}

async fn request_video_range(
    config: &ApiConfig,
    path: &str,
    content_type: &str,
    start: u64,
    end: u64,
    total: u64,
) -> Result<Vec<u8>, ApiError> {
    let length = end
        .checked_sub(start)
        .and_then(|n| n.checked_add(1))
        .filter(|n| *n <= 2 * 1024 * 1024 && end < total)
        .ok_or_else(ApiError::response)?;
    if !matches!(content_type, "video/mp4" | "video/webm") {
        return Err(ApiError::response());
    }
    let url = config
        .base_url
        .join(path)
        .map_err(|_| ApiError::internal())?;
    let response = config
        .client
        .get(url)
        .timeout(Duration::from_secs(20))
        .header(reqwest::header::ACCEPT, content_type)
        .header(reqwest::header::RANGE, format!("bytes={start}-{end}"))
        .send()
        .await
        .map_err(map_request_error)?;
    let headers = response.headers();
    let expected_range = format!("bytes {start}-{end}/{total}");
    if response.status() != reqwest::StatusCode::PARTIAL_CONTENT
        || headers
            .get(reqwest::header::CONTENT_TYPE)
            .and_then(|v| v.to_str().ok())
            != Some(content_type)
        || headers
            .get(reqwest::header::CONTENT_RANGE)
            .and_then(|v| v.to_str().ok())
            != Some(expected_range.as_str())
        || response.content_length() != Some(length)
    {
        return Err(ApiError::response());
    }
    let bytes = read_bytes_bounded(
        response,
        usize::try_from(length).map_err(|_| ApiError::response())?,
    )
    .await?;
    if bytes.len() as u64 != length {
        return Err(ApiError::response());
    }
    Ok(bytes)
}

pub(crate) async fn request_media_upload_part(
    config: &ApiConfig,
    path: &str,
    bytes: Vec<u8>,
    sha256: &str,
) -> Result<Value, ApiError> {
    let url = config
        .base_url
        .join(path)
        .map_err(|_| ApiError::internal())?;
    let response = config
        .client
        .request(Method::PUT, url)
        .timeout(MEDIA_PART_REQUEST_TIMEOUT)
        .header(reqwest::header::ACCEPT, "application/json")
        .header(reqwest::header::CONTENT_TYPE, "application/octet-stream")
        .header("X-Part-SHA256", sha256)
        .body(bytes)
        .send()
        .await
        .map_err(map_request_error)?;
    if !response.status().is_success() {
        return Err(ApiError::http(response.status()));
    }
    read_json_bounded(response, MAX_RESPONSE_BYTES).await
}

pub(crate) async fn request_media_download(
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
        .timeout(MEDIA_DOWNLOAD_TIMEOUT)
        .header(reqwest::header::ACCEPT, "application/octet-stream")
        .send()
        .await
        .map_err(map_request_error)?;
    if !response.status().is_success() {
        return Err(ApiError::http(response.status()));
    }
    Ok(response)
}

pub(crate) async fn request_bounded_bytes(
    config: &ApiConfig,
    method: Method,
    path: &str,
    request_content_type: Option<&str>,
    accept: &str,
    body: Option<Vec<u8>>,
    expected_response_content_type: &str,
    max_response_bytes: usize,
) -> Result<Vec<u8>, ApiError> {
    let url = config
        .base_url
        .join(path)
        .map_err(|_| ApiError::internal())?;
    let mut request = config
        .client
        .request(method, url)
        .timeout(REQUEST_TIMEOUT)
        .header(reqwest::header::ACCEPT, accept);
    if let Some(content_type) = request_content_type {
        request = request.header(reqwest::header::CONTENT_TYPE, content_type);
    }
    if let Some(body) = body {
        request = request.body(body);
    }

    let response = request.send().await.map_err(map_request_error)?;
    if !response.status().is_success() {
        return Err(ApiError::http(response.status()));
    }
    let response_content_type = response
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.split(';').next())
        .map(str::trim);
    if response_content_type != Some(expected_response_content_type) {
        return Err(ApiError::response());
    }
    read_bytes_bounded(response, max_response_bytes).await
}
