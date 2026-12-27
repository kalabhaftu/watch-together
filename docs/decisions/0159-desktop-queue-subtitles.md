# Desktop room queue subtitles

## Decision

Desktop members can select saved subtitles for the currently playing non-YouTube URL queue item. Room owners can upload bounded SRT or VTT files and remove saved tracks. Private room media keeps its existing subtitle workflow.

The library and queue editors share conversion, selection and validation. Native commands check the expected account and identifiers. Subtitle content is fetched through the bounded native request guard and validated before creating a local track URL.

Queue subtitle creation and deletion use the shared rate limiter when Redis is configured. Ownership is checked inside the room transaction.

## Verification

Desktop TypeScript and offline locked Cargo checking passed. Native room interaction, authorization against the updated API and synchronized playback remain unverified.

API typechecking and compilation passed for the shared limiter change. Cross-replica behavior remains unverified.
