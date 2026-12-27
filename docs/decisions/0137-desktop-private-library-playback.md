# Desktop private library playback

## Decision

The desktop player uses a Tauri custom protocol backed by authenticated requests to the API's private playback route. The native process retains one random, revocable capability at a time. It checks the active account, validates response ranges and limits each response to 2 MiB. A shared concurrency limit bounds media and subtitle requests.

The capability is revoked when the player closes or the account or API configuration changes. Requests are restricted to the main WebView. Saved WebVTT tracks are fetched with the same account checks and held in memory as revocable object URLs. MP4 and WebM are supported by the source implementation.

## Verification

Desktop TypeScript, offline Cargo check and Vite production build passed. Native WebView playback, seeking, account switching and subtitle rendering remain unverified. The Windows host does not verify macOS or Linux behavior.
