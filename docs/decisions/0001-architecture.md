# ADR 0001: Modular monolith and separate client runtimes

Date: 2026-11-29
Status: accepted as an initial design direction; implementation and operational assumptions remain to be verified.

## Context

The product requires shared accounts, private rooms, messages and playback across web, Windows desktop and Android, initially for small groups and constrained networks. Real-time media, untrusted media processing and remote browsing have distinct execution and security requirements.

## Decision

Start with a NestJS/Fastify modular monolith backed by PostgreSQL, using Redis for ephemeral coordination and jobs. Expose versioned HTTP and Socket.IO contracts; use LiveKit for media transport. Build web first, then packaged Tauri and Flutter clients against the same backend. Share TypeScript UI and contracts where appropriate; synchronize language-independent models with Dart. Keep resource-intensive or untrusted media and browser processing in isolated workers as those features are introduced. The browser worker remains disabled until its security gate is met.

## Consequences

This reduces early operational and distributed transaction complexity and gives one place to enforce domain policy, but requires disciplined module boundaries and may later need scaling or extraction. PostgreSQL retains durable state through Redis loss; presence and queued work still need explicit recovery semantics. Separate client runtimes preserve platform capabilities but require contract and cross-platform tests. LiveKit, TURN and media workers introduce operational cost and networking requirements; free software does not imply free hosting. The design does not guarantee synchronized playback or capture compatibility across platforms; these require measurements and device tests.

## Alternatives considered

Starting with independent services adds deployment and data consistency costs before usage warrants them. A hosted-site-only desktop wrapper would not meet the requirement for a locally packaged application. Treating Redis as the only message store risks data loss. Revisit boundaries with measured scaling, security or team needs, and record any major stack change before implementation.
