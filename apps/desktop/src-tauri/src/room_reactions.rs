use std::collections::HashSet;

use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use crate::validation::validate_room_id;
use crate::{current_config, request_json, ApiError, DesktopApiState};

const MAX_REACTION_MESSAGE_IDS: usize = 50;
const MAX_REACTION_MEMBERS: u64 = 50;
const REACTION_EMOJIS: [&str; 6] = ["👍", "❤️", "😂", "🎉", "😮", "👀"];

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_list_room_message_reactions(
    room_id: String,
    message_ids: Vec<String>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    if !(1..=MAX_REACTION_MESSAGE_IDS).contains(&message_ids.len()) {
        return Err(ApiError::validation(
            "Choose 1 to 50 unique message identifiers.",
        ));
    }

    let mut expected_ids = HashSet::with_capacity(message_ids.len());
    for message_id in &message_ids {
        validate_room_id(message_id)
            .map_err(|_| ApiError::validation("Message identifier is invalid."))?;
        if !expected_ids.insert(message_id.to_ascii_lowercase()) {
            return Err(ApiError::validation(
                "Choose 1 to 50 unique message identifiers.",
            ));
        }
    }

    // UUID characters and commas need no query-string escaping.
    let query = message_ids.join(",");
    let path = format!("rooms/{room_id}/message-reactions?messageIds={query}");
    let response = request_json(&current_config(&state)?, Method::GET, &path, None).await?;
    validate_reaction_list(response, &expected_ids)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_set_room_message_reaction(
    room_id: String,
    message_id: String,
    emoji: String,
    active: bool,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&room_id)?;
    validate_room_id(&message_id)
        .map_err(|_| ApiError::validation("Message identifier is invalid."))?;
    if !REACTION_EMOJIS.contains(&emoji.as_str()) {
        return Err(ApiError::validation(
            "Choose one of the supported reactions.",
        ));
    }

    let response = request_json(
        &current_config(&state)?,
        Method::PATCH,
        &format!("rooms/{room_id}/messages/{message_id}/reaction"),
        Some(json!({ "emoji": emoji, "active": active })),
    )
    .await?;
    validate_reaction_mutation(response, &message_id, &emoji, active)
}

fn validate_reaction_list(
    value: Value,
    expected_message_ids: &HashSet<String>,
) -> Result<Value, ApiError> {
    let object = value.as_object().ok_or_else(ApiError::response)?;
    if object.len() != 1 {
        return Err(ApiError::response());
    }
    let groups = object
        .get("reactions")
        .and_then(Value::as_array)
        .filter(|groups| groups.len() == expected_message_ids.len())
        .ok_or_else(ApiError::response)?;
    let mut seen_message_ids = HashSet::with_capacity(groups.len());

    for group in groups {
        let group = group.as_object().ok_or_else(ApiError::response)?;
        if group.len() != 2 {
            return Err(ApiError::response());
        }
        let message_id = group
            .get("messageId")
            .and_then(Value::as_str)
            .ok_or_else(ApiError::response)?;
        validate_room_id(message_id).map_err(|_| ApiError::response())?;
        let normalized_id = message_id.to_ascii_lowercase();
        if !expected_message_ids.contains(&normalized_id) || !seen_message_ids.insert(normalized_id)
        {
            return Err(ApiError::response());
        }

        let reactions = group
            .get("reactions")
            .and_then(Value::as_array)
            .filter(|reactions| reactions.len() <= REACTION_EMOJIS.len())
            .ok_or_else(ApiError::response)?;
        let mut seen_emojis = HashSet::with_capacity(reactions.len());
        for reaction in reactions {
            let reaction = reaction.as_object().ok_or_else(ApiError::response)?;
            if reaction.len() != 3 {
                return Err(ApiError::response());
            }
            let emoji = reaction
                .get("emoji")
                .and_then(Value::as_str)
                .filter(|emoji| REACTION_EMOJIS.contains(emoji))
                .ok_or_else(ApiError::response)?;
            reaction
                .get("count")
                .and_then(Value::as_u64)
                .filter(|count| (1..=MAX_REACTION_MEMBERS).contains(count))
                .ok_or_else(ApiError::response)?;
            if !seen_emojis.insert(emoji)
                || !reaction.get("reactedByMe").is_some_and(Value::is_boolean)
            {
                return Err(ApiError::response());
            }
        }
    }

    if seen_message_ids.len() != expected_message_ids.len() {
        return Err(ApiError::response());
    }
    Ok(value)
}

fn validate_reaction_mutation(
    value: Value,
    expected_message_id: &str,
    expected_emoji: &str,
    expected_active: bool,
) -> Result<Value, ApiError> {
    let mutation = value.as_object().ok_or_else(ApiError::response)?;
    if mutation.len() != 3 {
        return Err(ApiError::response());
    }
    let message_id = mutation
        .get("messageId")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    validate_room_id(message_id).map_err(|_| ApiError::response())?;
    let emoji = mutation
        .get("emoji")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::response)?;
    let active = mutation
        .get("active")
        .and_then(Value::as_bool)
        .ok_or_else(ApiError::response)?;
    if !message_id.eq_ignore_ascii_case(expected_message_id)
        || emoji != expected_emoji
        || active != expected_active
    {
        return Err(ApiError::response());
    }
    Ok(value)
}
