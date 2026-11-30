# Security and privacy design

Status: requirements with partial source implementation, updated 2026-11-30. Account/profile, room/chat and playback controls exist in code, but PostgreSQL runtime behavior and adversarial testing are not verified; this document is not a security guarantee.

## Threat model

Assets include account credentials and sessions, private room membership, messages, media and metadata, personal information, browser session state and infrastructure credentials. Threat actors include unauthenticated internet users, malicious registered members, a compromised client, malicious media or a hostile website opened by a browser worker. Clients, remote media, provider responses and every network boundary are untrusted. The API must independently authorize users against each resource and action. Operators have privileged infrastructure access; minimize their exposure to private content.

## Required controls

- Use HTTPS in deployment, explicit allowed origins and secure headers with a restrictive content security policy appropriate to each client. Protect cookie-authenticated mutations against CSRF and test cross-origin behavior.
- Use a maintained authentication implementation, Argon2id or an appropriately configured equivalent for passwords, short-lived sessions or tokens with rotation and revocation, and secure credential storage. Browser sessions should use secure HTTP-only cookies where applicable; do not store long-lived tokens in browser localStorage. Rate-limit authentication and other sensitive operations without logging credentials or tokens.
- Enforce ownership, membership, role and invitation rules server-side on every REST operation and Socket.IO subscription and command. Avoid object-reference authorization bypasses. Validate payloads and limit message sizes, frequency and resource consumption. Issue narrowly scoped, short-lived LiveKit credentials only after authorization.
- Validate file type, size and ownership; use generated storage keys, private storage, quotas and limited signed URLs. Process untrusted media in a restricted worker with resource limits. Never trust filenames or claimed MIME types alone. Treat media URL fetching as an SSRF boundary, including redirects and DNS resolution.
- Use parameterized database queries, output encoding and safe rendering to mitigate injection and XSS. Do not log passwords, tokens, message bodies or unnecessary personal data. Define retention, export and deletion behavior before storing personal data.
- Rooms are private by default. Microphone, camera and screen capture require explicit platform permission and user action; no hidden recording. Never bypass DRM, website restrictions or user permissions.
- Limit privileges, isolate secrets from client bundles and source control, scan dependencies and secrets, and test backup and restore. Development credentials are isolated and never reused for production.

## Browser isolation gate

Shared browsing is an advanced, disabled-by-default feature. Before exposure, establish per-session isolation, short-lived authorization, restricted host filesystem and native capabilities, CPU/memory/session quotas, idle termination and cleanup. Block private, loopback, link-local and cloud metadata destinations at the network boundary, including IPv6, redirects and DNS rebinding; test escape and SSRF attempts. Remote websites must never receive privileged Tauri commands. Evaluate maintained isolation alternatives and document residual risks before enabling the feature.

## Current implementation limits

Account/session, profile update, friend request/friendship, heartbeat presence, room membership, plain-text chat and playback authorization have source implementations. Friend mutations are serialized on both user rows; friend and pending-request counts are bounded. Presence updates are rate-limited and room heartbeats require membership; global online state is limited to friends, and room presence is limited to current room members. Browser sessions use HttpOnly cookies with hashed tokens; the desktop client keeps the same cookie in a Rust process-memory jar and exposes only narrow API commands to React. Production desktop API origins require HTTPS. Room and chat access is checked server-side, playback/queue mutations are owner-only, and shared media URLs are never fetched by the server. Chat is rendered as plain text, uses a room-bound monotonic sequence cursor, and has authenticated SSE wake-ups with a one-minute delta recovery poll. The in-memory event hub does not broadcast between API instances. Presence records and rate limits are single-instance; multi-instance deployment needs shared coordination. SSE stream and rate limits are process-local; same-process room leave closes streams immediately, while cross-process membership changes can take up to 30 seconds to reach an open stream. Database migration application and runtime authorization have not been verified. These controls still need production-safe shared coordination and adversarial review.

## Verification and limitations

For each feature, test negative authorization cases across separate users, malformed inputs, session expiry/revocation and reconnect behavior; add targeted tests for upload and URL handling when introduced. A build alone does not verify these properties. Hardware permissions and real-network connectivity need explicit manual tests. Until implementation and independent testing, no security or privacy guarantee is made. Report suspected vulnerabilities privately through the project's eventual security contact rather than placing secrets or exploitation details in public issues.
