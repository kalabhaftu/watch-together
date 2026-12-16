use reqwest::Method;
use serde_json::Value;
use std::time::Duration;

use super::{
    map_request_error, read_bytes_bounded, read_json_bounded, ApiConfig, ApiError,
    MAX_RESPONSE_BYTES, REQUEST_TIMEOUT,
};

const MEDIA_PART_REQUEST_TIMEOUT: Duration = Duration::from_secs(120);
const MEDIA_DOWNLOAD_TIMEOUT: Duration = Duration::from_secs(12 * 60 * 60);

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
