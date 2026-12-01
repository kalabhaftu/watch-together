# ADR 0024: Room-scoped LiveKit audio credentials

Date: 2026-12-02
Status: accepted; initial web/API source is being implemented.

## Context

The product uses LiveKit for voice, video, and screen sharing. The API owns room membership and authentication, while clients connect directly to the media service. LiveKit credentials must not be exposed to browser or native clients, and a client-provided participant identity, LiveKit room name, or grant would bypass the API's authorization boundary.

## Decision

- Add an authenticated `POST /rooms/:id/livekit-token` endpoint. It rechecks current membership for every mint and returns not-found for an absent room membership.
- Derive the LiveKit room name as `watch:<room UUID>`, and derive participant identity and display label from the authenticated account.
- Issue a five-minute token with room-join and subscribe permissions. The initial web voice milestone can publish microphone tracks only; data publishing, room administration, recording, SIP, camera, and screen-share publishing are not granted.
- Keep `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` on the API. Return only the configured media endpoint, room name, short-lived token, and expiry. Browsers connect directly to LiveKit; the Next.js API proxy forwards the session cookie and validates the response without signing tokens.
- Keep the token response in memory and do not persist it in local storage or account state. A client must require a user action before asking for microphone permission or joining.
- No database migration is needed for stateless token issuance. `LIVEKIT_URL`, `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET` are optional environment values; the endpoint fails closed when the service is not configured. Local `ws://` endpoints are limited to loopback development; deployed endpoints require `wss://`.

## Consequences and limits

This provides one server authorization point for web and future native clients while avoiding a custom WebRTC media server. The initial client implementation is audio-only; camera, device selection, push-to-talk, screen share, optional end-to-end encryption, and Android/Tauri adapters remain future work. End-to-end encryption is not claimed.

The current rate limits use the API process-local limiter and multiply across replicas. The account UUID is the participant identity, so the same account cannot be represented as two simultaneous participants in one LiveKit room. Token expiry does not disconnect a participant that is already connected; room leave, owner removal, account blocking, cross-process moderation, and service failure handling still need an explicit disconnection policy. PostgreSQL authorization, actual token issuance with configured credentials, LiveKit connectivity, permissions, and browser behavior remain runtime-unverified. No LiveKit service has been provisioned or deployed.
