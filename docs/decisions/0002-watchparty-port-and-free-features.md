# ADR 0002: Selective WatchParty port and free product features

Date: 2026-11-30
Status: accepted as the implementation direction.

## Context

The MIT-licensed `howardchung/watchparty` source contains reusable watch-room, playback and media behavior. Its React/Vite UI and Express/Socket.IO server are tightly coupled; its room implementation combines in-memory state, optional persistence, Firebase identity, subscription checks, messaging and media control. Copying the application wholesale would conflict with the approved Next.js/NestJS architecture and the planned separate desktop and Android clients.

Firebase and Stripe have distinct roles in the source: Firebase provides identity/authentication, while Stripe processes subscription payments and entitlements. The product decision is to make product features available without a paid tier; it does not eliminate the need for accounts or make hosting, bandwidth, storage, or media infrastructure free.

## Decision

- Port useful room, playback and media behavior selectively into the Next.js web client and NestJS/Fastify API. Preserve versioned, client-neutral contracts for later Tauri and Flutter clients.
- Rebuild the product UI with the existing Watch design system. Remove WatchParty product marks, names, copy and branded assets from user-facing surfaces.
- Preserve the upstream MIT copyright and license notice in `licenses/third-party/watchparty-MIT.txt` for any substantial code copied or adapted. Audit third-party assets and dependency licenses independently.
- Keep account identity in the planned first-party backend. Do not port the old localStorage session-secret/client-ID mechanism.
- Do not add Stripe, subscription checks or paid-only feature flags. Apply resource quotas, abuse controls and operational limits consistently to free accounts.

## Consequences

Selective porting keeps room/playback learning while preserving the target security and cross-platform architecture. It requires reimplementing integration code around the new contracts. Users will not encounter subscription tiers, but deployment and media usage can still incur operating costs and must remain bounded.
