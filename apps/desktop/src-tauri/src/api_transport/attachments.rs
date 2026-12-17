use reqwest::{header, Method};
use serde_json::Value;
use std::time::Duration;

use super::{
    map_request_error, read_bytes_bounded, read_json_bounded, ApiConfig, ApiError,
    MAX_RESPONSE_BYTES,
};

const ATTACHMENT_REQUEST_TIMEOUT: Duration = Duration::from_secs(120);

pub(crate) struct MessageAttachmentDownloadResponse {
    pub(crate) content_type: Option<String>,
    pub(crate) content_disposition: Option<String>,
    pub(crate) content_length: Option<u64>,
    pub(crate) cache_control: Option<String>,
    pub(crate) vary: Option<String>,
    pub(crate) nosniff: Option<String>,
    pub(crate) bytes: Vec<u8>,
}

pub(crate) async fn request_message_attachment_upload(
    config: &ApiConfig,
    path: &str,
    encoded_file_name: &str,
    bytes: Vec<u8>,
) -> Result<Value, ApiError> {
    let url = config
        .base_url
        .join(path)
        .map_err(|_| ApiError::internal())?;
    let content_length = bytes.len().to_string();
    let response = config
        .client
        .request(Method::POST, url)
        .timeout(ATTACHMENT_REQUEST_TIMEOUT)
        .header(header::ACCEPT, "application/json")
        .header(header::CONTENT_TYPE, "application/octet-stream")
        .header(header::CONTENT_LENGTH, content_length)
        .header("X-File-Name", encoded_file_name)
        .body(bytes)
        .send()
        .await
        .map_err(map_request_error)?;
    if !response.status().is_success() {
        return Err(ApiError::http(response.status()));
    }
    let response_content_type = response
        .headers()
        .get(header::CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.split(';').next())
        .map(str::trim);
    if response_content_type != Some("application/json") {
        return Err(ApiError::response());
    }
    read_json_bounded(response, MAX_RESPONSE_BYTES).await
}

pub(crate) async fn request_message_attachment_delete(
    config: &ApiConfig,
    path: &str,
) -> Result<(), ApiError> {
    let url = config
        .base_url
        .join(path)
        .map_err(|_| ApiError::internal())?;
    let response = config
        .client
        .request(Method::DELETE, url)
        .timeout(ATTACHMENT_REQUEST_TIMEOUT)
        .header(header::ACCEPT, "application/json")
        .send()
        .await
        .map_err(map_request_error)?;
    if response.status() == reqwest::StatusCode::NO_CONTENT {
        Ok(())
    } else if !response.status().is_success() {
        Err(ApiError::http(response.status()))
    } else {
        Err(ApiError::response())
    }
}

pub(crate) async fn request_message_attachment_download(
    config: &ApiConfig,
    path: &str,
    max_response_bytes: usize,
) -> Result<MessageAttachmentDownloadResponse, ApiError> {
    let url = config
        .base_url
        .join(path)
        .map_err(|_| ApiError::internal())?;
    let response = config
        .client
        .get(url)
        .timeout(ATTACHMENT_REQUEST_TIMEOUT)
        .header(header::ACCEPT, "application/octet-stream")
        .send()
        .await
        .map_err(map_request_error)?;
    if !response.status().is_success() {
        return Err(ApiError::http(response.status()));
    }

    let (content_type, content_disposition, content_length, cache_control, vary, nosniff) = {
        let headers = response.headers();
        (
            header_string(headers, header::CONTENT_TYPE),
            header_string(headers, header::CONTENT_DISPOSITION),
            headers
                .get(header::CONTENT_LENGTH)
                .and_then(|value| value.to_str().ok())
                .and_then(|value| value.parse::<u64>().ok()),
            header_string(headers, header::CACHE_CONTROL),
            header_string(headers, header::VARY),
            header_string(headers, "X-Content-Type-Options"),
        )
    };
    let bytes = read_bytes_bounded(response, max_response_bytes).await?;
    let response_headers = MessageAttachmentDownloadResponse {
        content_type,
        content_disposition,
        content_length,
        cache_control,
        vary,
        nosniff,
        bytes,
    };
    Ok(response_headers)
}

fn header_string(
    headers: &header::HeaderMap,
    name: impl reqwest::header::AsHeaderName,
) -> Option<String> {
    headers
        .get(name)
        .and_then(|value| value.to_str().ok())
        .map(str::to_owned)
}
