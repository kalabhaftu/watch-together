use std::collections::HashSet;

use reqwest::Method;
use serde_json::{json, Value};
use tauri::State;

use crate::message_reaction_contract::{
    validate_reaction_list, validate_reaction_mutation, REACTION_EMOJIS,
};
use crate::validation::validate_room_id;
use crate::{current_config, request_json, ApiError, DesktopApiState};

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_list_direct_message_reactions(
    conversation_id: String,
    message_ids: Vec<String>,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&conversation_id)?;
    if !(1..=50).contains(&message_ids.len()) {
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
    let path = format!(
        "direct-messages/conversations/{conversation_id}/reactions?messageIds={}",
        message_ids.join(",")
    );
    let response = request_json(&current_config(&state)?, Method::GET, &path, None).await?;
    let response = validate_reaction_list(response, &expected_ids)?;
    // A direct conversation has only two participants.
    let groups = response["reactions"]
        .as_array()
        .ok_or_else(ApiError::response)?;
    if groups.iter().any(|group| {
        group["reactions"].as_array().is_some_and(|reactions| {
            reactions
                .iter()
                .any(|reaction| reaction["count"].as_u64().is_some_and(|count| count > 2))
        })
    }) {
        return Err(ApiError::response());
    }
    Ok(response)
}

#[tauri::command(rename_all = "camelCase")]
pub(crate) async fn desktop_set_direct_message_reaction(
    conversation_id: String,
    message_id: String,
    emoji: String,
    active: bool,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_room_id(&conversation_id)?;
    validate_room_id(&message_id)
        .map_err(|_| ApiError::validation("Message identifier is invalid."))?;
    if !REACTION_EMOJIS.contains(&emoji.as_str()) {
        return Err(ApiError::validation(
            "Choose one of the supported reactions.",
        ));
    }
    let response = request_json(
        &current_config(&state)?,
        Method::PUT,
        &format!("direct-messages/conversations/{conversation_id}/messages/{message_id}/reaction"),
        Some(json!({ "emoji": emoji, "active": active })),
    )
    .await?;
    validate_reaction_mutation(response, &message_id, &emoji, active)
}
