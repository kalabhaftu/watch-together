use reqwest::{Method, StatusCode};
use serde_json::Value;

use super::{map_request_error, read_json_bounded, ApiConfig, ApiError, MAX_RESPONSE_BYTES};

pub(crate) async fn request_account_deletion(
    config: &ApiConfig,
    body: Value,
) -> Result<(), ApiError> {
    let url = config
        .base_url
        .join("auth/account")
        .map_err(|_| ApiError::internal())?;
    let response = config
        .client
        .request(Method::DELETE, url)
        .header(reqwest::header::ACCEPT, "application/json")
        .json(&body)
        .send()
        .await
        .map_err(map_request_error)?;
    if response.status() == StatusCode::NO_CONTENT {
        return Ok(());
    }
    let status = response.status();
    if status == StatusCode::CONFLICT {
        let code = read_json_bounded(response, MAX_RESPONSE_BYTES)
            .await
            .ok()
            .and_then(|value| value.get("code").and_then(Value::as_str).map(str::to_owned));
        return Err(match code.as_deref() {
            Some("ROOMS_REQUIRE_TRANSFER") => ApiError::rooms_require_transfer(),
            Some("ROOM_MEMBERSHIP_CHANGED") => ApiError::room_membership_changed(),
            _ => ApiError::http(status),
        });
    }
    if !status.is_success() {
        return Err(ApiError::http(status));
    }
    Err(ApiError::response())
}
