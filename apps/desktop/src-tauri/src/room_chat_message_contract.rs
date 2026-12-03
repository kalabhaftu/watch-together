use serde_json::Value;

pub(crate) fn read_messages_changed_event(value: &Value) -> Option<u64> {
    let event = value.as_object()?;
    if event.len() != 1 {
        return None;
    }
    event
        .get("latestMessageSequence")
        .and_then(Value::as_u64)
        .filter(|sequence| *sequence > 0 && *sequence <= 9_007_199_254_740_991)
}

pub(crate) fn read_message_mutation_event(value: &Value) -> bool {
    let Some(event) = value.as_object() else {
        return false;
    };
    event.len() == 1 && event.get("changed").and_then(Value::as_bool) == Some(true)
}
