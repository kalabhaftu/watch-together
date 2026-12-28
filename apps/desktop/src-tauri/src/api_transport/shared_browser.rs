use std::time::Duration;

use reqwest::{
    header::{ACCEPT, SET_COOKIE},
    Method, Url,
};
use time::{format_description::well_known::Rfc3339, OffsetDateTime};

use super::{map_request_error, read_json_bounded, ApiConfig, ApiError, MAX_RESPONSE_BYTES};
use crate::validation::validate_api_origin;

pub(crate) struct SharedBrowserGrant {
    pub(crate) origin: Url,
    pub(crate) cookie: String,
    pub(crate) expires_at: String,
    pub(crate) lifetime: Duration,
}

fn single_header(headers: &reqwest::header::HeaderMap, name: &str) -> Result<String, ApiError> {
    let values = headers.get_all(name);
    let mut iter = values.iter();
    let value = iter
        .next()
        .and_then(|v| v.to_str().ok())
        .ok_or_else(ApiError::response)?;
    if iter.next().is_some() || value.len() > 2048 {
        return Err(ApiError::response());
    }
    Ok(value.to_owned())
}

fn scoped_cookie(raw: &str, expected_path: &str, secure_origin: bool) -> Result<String, ApiError> {
    let mut parts = raw.split(';');
    let pair = parts.next().ok_or_else(ApiError::response)?.trim();
    let token = pair
        .strip_prefix("watch_shared_browser=")
        .ok_or_else(ApiError::response)?;
    if token.len() != 43
        || !token
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
    {
        return Err(ApiError::response());
    }
    let mut path = false;
    let mut http_only = false;
    let mut same_site = false;
    let mut secure = false;
    let mut max_age = false;
    let mut expires = false;
    for part in parts {
        let part = part.trim();
        let (name, value) = part
            .split_once('=')
            .map_or((part, None), |(n, v)| (n, Some(v)));
        match (name.to_ascii_lowercase().as_str(), value) {
            ("path", Some(v)) if !path && v == expected_path => path = true,
            ("httponly", None) if !http_only => http_only = true,
            ("samesite", Some(v)) if !same_site && v.eq_ignore_ascii_case("strict") => {
                same_site = true
            }
            ("secure", None) if !secure => secure = true,
            ("max-age", Some(v))
                if !max_age && v.parse::<u64>().is_ok_and(|n| (1..=3600).contains(&n)) =>
            {
                max_age = true
            }
            ("expires", Some(v)) if !expires && !v.is_empty() => expires = true,
            _ => return Err(ApiError::response()),
        }
    }
    if !path || !http_only || !same_site || !max_age || !expires || (secure_origin && !secure) {
        return Err(ApiError::response());
    }
    Ok(pair.to_owned())
}

/// The cookie is used only by the native bridge. The API announces the separately
/// configured public gateway origin; never infer a destination from the WebView.
pub(crate) async fn request_shared_browser_grant(
    config: &ApiConfig,
    room_id: &str,
    session_id: &str,
) -> Result<SharedBrowserGrant, ApiError> {
    let url = config.api_url(&format!(
        "rooms/{room_id}/shared-browser/session/{session_id}/join-credential"
    ))?;
    let response = config
        .client
        .request(Method::POST, url)
        .header(ACCEPT, "application/json")
        .send()
        .await
        .map_err(map_request_error)?;
    if !response.status().is_success() {
        return Err(ApiError::http(response.status()));
    }
    let origin_text = single_header(response.headers(), "x-watch-shared-browser-origin")?;
    let origin = validate_api_origin(&origin_text)?;
    if origin.as_str().trim_end_matches('/') != origin_text {
        return Err(ApiError::response());
    }
    let path = format!("/shared-browser/rooms/{room_id}/sessions/{session_id}");
    let raw_cookie = single_header(response.headers(), SET_COOKIE.as_str())?;
    let cookie = scoped_cookie(&raw_cookie, &path, origin.scheme() == "https")?;
    let body = read_json_bounded(response, MAX_RESPONSE_BYTES).await?;
    let fields = body.as_object().ok_or_else(ApiError::response)?;
    if fields.len() != 2
        || fields.get("gatewayPath").and_then(|v| v.as_str()) != Some(path.as_str())
    {
        return Err(ApiError::response());
    }
    let expires_at = fields
        .get("expiresAt")
        .and_then(|v| v.as_str())
        .ok_or_else(ApiError::response)?
        .to_owned();
    let expiry = OffsetDateTime::parse(&expires_at, &Rfc3339).map_err(|_| ApiError::response())?;
    let remaining = expiry - OffsetDateTime::now_utc();
    if remaining.whole_seconds() < 1 || remaining.whole_seconds() > 3600 {
        return Err(ApiError::response());
    }
    let lifetime = Duration::try_from(remaining).map_err(|_| ApiError::response())?;
    Ok(SharedBrowserGrant {
        origin,
        cookie,
        expires_at,
        lifetime,
    })
}
