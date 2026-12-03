use serde_json::{json, Value};

pub(crate) fn is_valid_uuid(value: &str) -> bool {
    let bytes = value.as_bytes();
    bytes.len() == 36
        && [8, 13, 18, 23].iter().all(|index| bytes[*index] == b'-')
        && bytes
            .iter()
            .enumerate()
            .all(|(index, byte)| [8, 13, 18, 23].contains(&index) || byte.is_ascii_hexdigit())
        && matches!(bytes[14], b'1'..=b'8')
        && matches!(bytes[19].to_ascii_lowercase(), b'8' | b'9' | b'a' | b'b')
}

pub(crate) fn read_typing_event(value: &Value) -> Option<Value> {
    let event = value.as_object()?;
    if event.len() != 4 {
        return None;
    }

    let user_id = event.get("userId")?.as_str()?;
    if !is_valid_uuid(user_id) {
        return None;
    }

    let username = event.get("username")?.as_str()?;
    if !(3..=24).contains(&username.len())
        || !username
            .bytes()
            .all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit() || byte == b'_')
    {
        return None;
    }

    let display_name = event.get("displayName")?.as_str()?;
    if display_name.trim().is_empty() || display_name.chars().count() > 50 {
        return None;
    }

    let is_typing = event.get("isTyping")?.as_bool()?;
    Some(json!({
        "userId": user_id,
        "username": username,
        "displayName": display_name,
        "isTyping": is_typing,
    }))
}
