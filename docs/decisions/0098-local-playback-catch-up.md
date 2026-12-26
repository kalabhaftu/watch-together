# 0098 Local playback catch-up

## Decision

Web and desktop offer a local catch-up action for loaded native video and YouTube players. It seeks toward the current room clock and follows the room’s play or pause state. It does not issue a shared seek or play command. Native video checks its current seekable ranges. The YouTube iframe API does not expose those ranges, so the action requires a ready player and a known duration.

Host streams and embedded sources without a controllable player remain outside this action. The shared YouTube adapter suppresses provider events caused by local correction while preserving normal room-end handling when the room clock reaches the end.

## Limits

Browser autoplay, seekability, provider event ordering and native WebView behavior remain unverified. The YouTube action requests a seek asynchronously.
