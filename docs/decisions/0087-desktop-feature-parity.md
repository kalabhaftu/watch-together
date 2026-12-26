# 0087 Desktop feature parity

## Decision

The independent Tauri client uses the existing Web/API contracts for room playback and chat permissions, owner message moderation, direct-message reactions, room queue suggestions, screenings, and account email-change requests. Focused Rust commands validate requests and responses. The desktop UI refreshes permissions and reactions while visible and retains server authorization as the authority.

Room creation can include an initial video and an optional separately scheduled screening. Partial or uncertain responses retain the created room or direct the user to check existing rooms and schedules before retrying. Calendar export uses the WebView download path. Email change confirmation uses the emailed Web link.

Subtitle display preferences are stored locally without files, track URLs or credentials. The clients share display-preference validation. The WebView content policy permits HTTPS media and blob-backed local tracks, with network connections restricted to supported secure schemes and configured API origins.

## Limits

The shared browser remains Web-only. The gateway requires the configured public Web origin and a path-scoped HttpOnly cookie. A desktop WebView has a different origin and its cookie store is separate from the native HTTP client. An embedded desktop client needs a separately reviewed, narrowly scoped native transport bridge with TLS validation, fixed destinations, revocation and cleanup. The gateway origin checks must remain intact.

TypeScript, Vite production build and offline Cargo check passed. Vite reports large media chunks. Native packaging, WebView media and calendar behavior, live permissions and delivery still require runtime verification.
