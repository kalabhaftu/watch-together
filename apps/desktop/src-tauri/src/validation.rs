use reqwest::Url;

use crate::ApiError;

pub(crate) fn validate_api_origin(value: &str) -> Result<Url, ApiError> {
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

pub(crate) fn validate_text(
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

pub(crate) fn validate_room_id(value: &str) -> Result<(), ApiError> {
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

pub(crate) fn validate_notification_id(value: &str) -> Result<String, ApiError> {
    let bytes = value.as_bytes();
    if bytes.len() != 36
        || !bytes.iter().enumerate().all(|(index, byte)| match index {
            8 | 13 | 18 | 23 => *byte == b'-',
            _ => byte.is_ascii_hexdigit(),
        })
    {
        return Err(ApiError::validation("Notification identifier is invalid."));
    }
    Ok(value.to_ascii_lowercase())
}

pub(crate) fn validate_message_content(value: &str) -> Result<(), ApiError> {
    let characters = value.chars().count();
    if value.trim().is_empty() || value.contains('\0') || characters > 2_000 || value.len() > 8_000
    {
        return Err(ApiError::validation(
            "Messages must contain 1 to 2,000 characters.",
        ));
    }
    Ok(())
}

pub(crate) fn validate_message_cursor(value: &str) -> Result<(), ApiError> {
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

pub(crate) fn validate_media_url(value: &str) -> Result<String, ApiError> {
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

pub(crate) fn validate_media_title(value: &str) -> Result<(), ApiError> {
    if value.trim().is_empty()
        || value.chars().count() > 120
        || value.len() > 480
        || value.chars().any(char::is_control)
    {
        return Err(ApiError::validation("Title must be 1 to 120 characters."));
    }
    Ok(())
}

pub(crate) fn valid_utc_timestamp(value: &str) -> bool {
    (20..=40).contains(&value.len()) && value.contains('T') && value.ends_with('Z')
}
