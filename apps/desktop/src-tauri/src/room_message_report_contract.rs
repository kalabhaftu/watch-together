use std::collections::HashSet;

use serde_json::Value;

use crate::validation::{valid_utc_timestamp, validate_room_id};
use crate::ApiError;

pub(crate) fn valid_reason(value: &str) -> bool {
    matches!(value, "spam" | "harassment" | "inappropriate" | "other")
}

pub(crate) fn valid_status(value: &str) -> bool {
    matches!(value, "open" | "resolved" | "dismissed")
}

pub(crate) fn valid_decision(value: &str) -> bool {
    matches!(value, "resolved" | "dismissed")
}

pub(crate) fn normalize_details(value: &str) -> Result<Option<String>, ApiError> {
    let normalized = value.replace("\r\n", "\n");
    let details = normalized.trim();
    if details.len() > 500 || details.chars().any(|c| c.is_control() && c != '\n') {
        return Err(ApiError::validation(
            "Report details must be plain text of at most 500 bytes.",
        ));
    }
    Ok((!details.is_empty()).then(|| details.to_owned()))
}

fn response_id(value: &Value) -> Result<&str, ApiError> {
    let id = value.as_str().ok_or_else(ApiError::response)?;
    validate_room_id(id).map_err(|_| ApiError::response())?;
    Ok(id)
}

pub(crate) fn validate_submission(value: Value) -> Result<Value, ApiError> {
    let object = value
        .as_object()
        .filter(|o| o.len() == 2)
        .ok_or_else(ApiError::response)?;
    let id = response_id(object.get("id").ok_or_else(ApiError::response)?)?;
    if !matches!(id.as_bytes()[14].to_ascii_lowercase(), b'1'..=b'8')
        || !matches!(
            id.as_bytes()[19].to_ascii_lowercase(),
            b'8' | b'9' | b'a' | b'b'
        )
        || !object
            .get("status")
            .and_then(Value::as_str)
            .is_some_and(valid_status)
    {
        return Err(ApiError::response());
    }
    Ok(value)
}

pub(crate) fn validate_review_page(value: Value) -> Result<Value, ApiError> {
    let object = value
        .as_object()
        .filter(|o| o.len() == 2)
        .ok_or_else(ApiError::response)?;
    let reports = object
        .get("reports")
        .and_then(Value::as_array)
        .filter(|r| r.len() <= 50)
        .ok_or_else(ApiError::response)?;
    let cursor = object.get("nextCursor").ok_or_else(ApiError::response)?;
    if !cursor.is_null() {
        let cursor_id = response_id(cursor)?;
        if !reports
            .last()
            .and_then(|r| r.get("id"))
            .and_then(Value::as_str)
            .is_some_and(|id| id.eq_ignore_ascii_case(cursor_id))
        {
            return Err(ApiError::response());
        }
    }
    let mut seen = HashSet::new();
    for report in reports {
        let fields = report
            .as_object()
            .filter(|o| o.len() == 6)
            .ok_or_else(ApiError::response)?;
        let id = response_id(fields.get("id").ok_or_else(ApiError::response)?)?;
        response_id(fields.get("messageId").ok_or_else(ApiError::response)?)?;
        if !seen.insert(id.to_ascii_lowercase())
            || !fields
                .get("reason")
                .and_then(Value::as_str)
                .is_some_and(valid_reason)
            || !fields
                .get("createdAt")
                .and_then(Value::as_str)
                .is_some_and(valid_utc_timestamp)
        {
            return Err(ApiError::response());
        }
        let details = fields.get("details").ok_or_else(ApiError::response)?;
        if !details.is_null() {
            let text = details.as_str().ok_or_else(ApiError::response)?;
            if normalize_details(text)
                .map_err(|_| ApiError::response())?
                .as_deref()
                != Some(text)
            {
                return Err(ApiError::response());
            }
        }
        let preview = fields.get("messagePreview").ok_or_else(ApiError::response)?;
        if !preview.is_null() {
            let text = preview.as_str().ok_or_else(ApiError::response)?;
            if text.chars().count() > 500 || text.contains('\0') {
                return Err(ApiError::response());
            }
        }
    }
    Ok(value)
}

pub(crate) fn validate_review_result(
    value: Value,
    report_id: &str,
    status: &str,
) -> Result<Value, ApiError> {
    let object = value
        .as_object()
        .filter(|o| o.len() == 2)
        .ok_or_else(ApiError::response)?;
    if !response_id(object.get("id").ok_or_else(ApiError::response)?)?
        .eq_ignore_ascii_case(report_id)
        || object.get("status").and_then(Value::as_str) != Some(status)
    {
        return Err(ApiError::response());
    }
    Ok(value)
}
