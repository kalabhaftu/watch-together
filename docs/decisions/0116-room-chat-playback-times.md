# Room chat playback timestamps

## Decision

Web users can opt in to include the room playback time with a message. The API captures the current server-authoritative position while holding the room lock. The timestamp is stored separately so existing message responses remain compatible with older clients. The Web outbox preserves the opt-in across retries and the server records the position when it accepts the message.

Room members can request timestamps for up to 50 messages at once. The API applies room membership, message deletion and block visibility rules. Deleting messages also removes their timestamp metadata. The Web client batches requests, retries transient failures with bounded backoff and refreshes missing entries when the window regains focus.

## Verification and limits

API and Web typechecks and builds and Drizzle consistency passed. Migration 0074 must be applied before starting the updated API. Live authorization, offline delivery and playback timing remain unverified. The timestamp does not identify a media source or provide seeking, and an offline retry can record a later position.
