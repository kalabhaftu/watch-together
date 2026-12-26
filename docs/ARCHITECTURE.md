# Architecture

Status: proposed foundation, 2026-11-29. This document describes the intended system, not capabilities already delivered. See [PROGRESS.md](PROGRESS.md) for verified status.

## Shape and boundaries

The product is a single repository with independent web (Next.js), desktop (Tauri 2, React and Vite), and Android (Native Kotlin + Jetpack Compose) clients. They use one versioned backend and the same accounts and durable room data. Desktop packages its own UI and must not depend on Next.js server functions. Android consumes language-independent contracts; it does not share React code.

The backend starts as a NestJS modular monolith with Fastify. Domain services enforce policy independently of HTTP and socket transports. PostgreSQL is the durable source of truth; Redis may provide ephemeral presence, caching, coordination and BullMQ queues, but is not the sole store for messages or user data. Isolated media and browser workers are separate execution boundaries only where their resource and security needs justify them.

```mermaid
flowchart LR
  W[Web] -->|REST / Socket.IO| API[NestJS API]
  D[Desktop] -->|REST / Socket.IO| API
  A[Android] -->|REST / Socket.IO| API
  API --> PG[(PostgreSQL)]
  API --> R[(Redis)]
  API --> OBJ[(Private object storage)]
  API --> Q[Job queue]
  Q --> MW[Media worker]
  API -. authorized sessions .-> BW[Isolated browser worker]
  W <-->|WebRTC| LK[LiveKit]
  D <-->|WebRTC| LK
  A <-->|WebRTC| LK
```

Lines represent planned integration, not existing deployments. STUN/TURN, TLS termination, network isolation and observability are omitted from the diagram for clarity and must be designed and tested before deployment.

## Data and contracts

Planned domains include identity and sessions, profiles and friendships, rooms and membership, invitations, conversations and messages, playback and queues, media assets and renditions, notifications and administration. Use foreign keys, constraints, transactions and suitable indexes; timestamps are UTC and list endpoints use cursor pagination where appropriate. Drizzle migrations are reviewed and applied explicitly. Production destructive changes require a separate migration and recovery plan. Define exact schemas alongside each feature rather than treating an entity list as an implemented database.

HTTP handles ordinary operations, SSE (Server-Sent Events) carries authorized application wake-ups and playback state, and LiveKit carries real-time media. Version the API, validate inputs at runtime, publish OpenAPI from the server, and keep TypeScript and Kotlin models synchronized from shared contracts. Document event schemas, acknowledgments, retry/idempotency and authorization; contract tests should detect incompatibility. A successful connection never grants blanket access to a room: authorize each relevant subscription and command.

## Playback and media

An authoritative per-room playback snapshot carries a tagged URL or sampled local-file identity, revision, position, play state, rate, and server timestamp in source. Owners update ordered revisions; clients estimate clock offset, ignore older snapshots, and recover state after reconnecting. The current web player corrects small drift gradually and seeks when drift passes its provisional threshold; browser/device behavior still needs runtime measurement. Shared screen streams are distinct from synchronized independent players.

Local-file playback is implemented in web and Tauri source: snapshots carry a bounded sampled fingerprint and each device selects its own matching copy. The API does not receive media bytes, names, paths, MIME types, or object URLs. Web and Tauri owners can explicitly capture the matched local video element and publish available tracks to a dedicated UUID-generation LiveKit room; current members can join only the active stream generation. This host stream is separate from synchronized independent players and remains runtime-unverified. It does not upload or transcode the source, and it does not use OS display capture. See [ADR 0025](decisions/0025-synchronized-local-file-playback.md) and [ADR 0067](decisions/0067-host-streaming-local-room-files.md) for contracts, limits, and verification status.

Media sources expose explicit capabilities and errors. Direct URLs, matching local files, authorized uploads and provider integrations have different playback and rights constraints. Local synchronized copies exchange playback events rather than media; a local file must not be uploaded without consent. CORS, codecs, expired URLs and protected content may prevent playback. FFmpeg/FFprobe processing and private object storage are planned for a later milestone, with quotas and access control. The proposed quota and lifecycle baseline is in [ADR 0005](decisions/0005-private-media-library-limits.md); provider and cost validation are still open. Room owners can explicitly share their own MP4/WebM assets through room-queue references; the API checks current membership for each authenticated range request and keeps the original file private. The Web proxy carries the browser session, while Tauri needs a separate authenticated media transport. See [ADR 0057](decisions/0057-room-scoped-private-media.md). Never bypass DRM or platform permissions.

## Delivery sequence and operations

Build the web and backend foundations first. Once API contracts are stable, the independent desktop client may consume them in parallel without depending on Next.js server code. Start Android after database-backed API behavior is verified. Add dependencies only when needed; pin and lock versions. Design for private small rooms, constrained bandwidth and low-end devices. Infrastructure should be reproducible locally, and production must support persistent connections, UDP where required, backups, monitoring and recovery. Browser sessions remain disabled until isolation, network egress restrictions, quotas, cleanup and adversarial testing are complete. No deployment or scale, performance or security guarantee follows from this design.

See [SECURITY.md](SECURITY.md) for trust boundaries and [decisions/0001-architecture.md](decisions/0001-architecture.md) for trade-offs.
