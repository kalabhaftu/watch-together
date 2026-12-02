# ADR 0024: Room-scoped LiveKit media credentials

Date: 2026-12-02
Status: accepted; web/API source is implemented, provider and browser runtime verification remain.

## Context

The product uses LiveKit for voice, video, and screen sharing. The API owns room membership and authentication, while clients connect directly to the media service. LiveKit credentials must not be exposed to browser or native clients, and a client-provided participant identity, LiveKit room name, or grant would bypass the API's authorization boundary.

## Decision

- Add an authenticated `POST /rooms/:id/livekit-token` endpoint. It rechecks current membership for every mint and returns not-found for an absent room membership.
- Derive the LiveKit room name as `watch:<room UUID>`, and derive participant identity and display label from the authenticated account.
- Issue a five-minute token with room-join and subscribe permissions. Web clients may publish microphone, camera, screen-share video, and screen-share audio tracks. Camera and screen capture each require a separate user action; screen audio capture is opt-in, varies by browser and selected source, and remains private with video until a second Share action publishes it. Data publishing, room administration, recording, and SIP are not granted.
- Keep `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` on the API. Return only the configured media endpoint, room name, short-lived token, and expiry. Browsers connect directly to LiveKit; the Next.js API proxy forwards the session cookie and validates the response without signing tokens.
- Keep the token response in memory and do not persist it in local storage or account state. A client must require a user action before joining and requesting microphone permission, and separate user actions before requesting camera permission and screen capture; screen audio capture requires an explicit opt-in and a second Share action to publish.
- No database migration is needed for stateless token issuance. `LIVEKIT_URL`, `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET` are optional environment values; the endpoint fails closed when the service is not configured. Local `ws://` endpoints are limited to loopback development; deployed endpoints require `wss://`.
- Serialize token issuance against membership exit by locking the membership row. Room leave and owner member removal call LiveKit's participant-removal API before deleting membership, with a token-revocation timestamp and a short RPC timeout. If a configured LiveKit admin call fails, the membership transaction rolls back; if the deployment has no LiveKit configuration, no media token can be issued by that API process and the membership mutation proceeds without an RPC.

## Consequences and limits

This provides one server authorization point for web and future native clients while avoiding a custom WebRTC media server. The web client now provides audio with optional push-to-talk (ADR 0033), opt-in camera video and preview with camera quality selection (ADR 0032), explicit camera-device selection (ADR 0034), and preview-first screen sharing with configurable quality targets (ADR 0035). Optional end-to-end encryption and Android/Tauri adapters remain future work. End-to-end encryption is not claimed.

The current rate limits use the API process-local limiter and multiply across replicas. The account UUID is the participant identity, so the same account cannot be represented as two simultaneous participants in one LiveKit room. The API now requests participant removal and revocation on leave/owner removal; verify these operations against the chosen LiveKit Cloud or self-hosted version, including whether an offline token is revoked. Keep API credentials configured while calls may be active so the removal path can reach LiveKit. Account-block moderation, cross-process rate limits, and service failure/recovery behavior still need verification. PostgreSQL authorization, actual token issuance with configured credentials, LiveKit connectivity, permissions, and browser behavior remain runtime-unverified. No LiveKit service has been provisioned or deployed.

The participant-removal call uses the documented server SDK operation and `revokeTokenTs` option ([RoomServiceClient](https://docs.livekit.io/reference/server-sdk-js/classes/RoomServiceClient.html), [token grants](https://docs.livekit.io/frontends/reference/tokens-grants/)); the behavior still needs verification against the configured service.

The browser camera control uses LiveKit's `LocalParticipant.setCameraEnabled` after a separate user action, allowing the browser's camera permission prompt to run ([camera and microphone](https://docs.livekit.io/transport/media/publish/)). Screen sharing creates local video capture on a user action, keeps it unpublished for preview, and publishes after a second user action. Optional audio capture is requested only after opt-in and may not be supplied by the browser/source; the client publishes it under the separate screen-share-audio source. The API allowlist includes microphone, camera, screen-share video, and screen-share audio ([token grants](https://docs.livekit.io/frontends/reference/tokens-grants/)). Provider and browser behavior remain unverified.
