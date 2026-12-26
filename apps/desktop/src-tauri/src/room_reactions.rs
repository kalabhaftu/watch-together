use std::collections::HashSet;

use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use crate::message_reaction_contract::{
    validate_reaction_list, validate_reaction_mutation, REACTION_EMOJIS,
};
use crate::validation::validate_room_id;
use crate::{current_config, request_json, ApiError, DesktopApiState};

const MAX_REACTION_MESSAGE_IDS: usize = 50;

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
