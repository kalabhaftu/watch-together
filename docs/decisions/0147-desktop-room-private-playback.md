# Desktop playback of room-shared private media

## Decision

Desktop opens room-shared private MP4 and WebM media through a revocable native playback capability. The native transport checks the active account and requests bounded ranges from the room-authorized API endpoint. Saved subtitles use the same capability and room-specific authorization.

The desktop client can view a share created on Web. Creating a share from desktop remains unavailable because the existing share creation route requires a browser origin. The client does not fabricate an origin.

## Verification

Desktop TypeScript and offline locked Rust checks passed. Native WebView playback, codec support, seeking and live authorization revocation remain unverified.
