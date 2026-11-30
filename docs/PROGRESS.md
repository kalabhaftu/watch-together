# Progress

Last updated: 2026-11-30. Canonical project status.

**Current milestone:** Phase 1 — API and web foundation, in progress; Phase 0 local infrastructure validation remains incomplete. No milestone completion percentage is claimed.

**Product status:** The Next.js app includes account registration/sign-in/email verification, username/display-name editing, private room creation/invites, plain-text room chat with paginated history, room SSE wake-ups and a 60-second recovery poll, a friends page, and room/member presence indicators in source. The NestJS/Fastify API includes authenticated friend requests/friendships and presence, in addition to account, room, chat, playback and queue permissions. Friend relationships are capped at 200 per user; pending inbound and outbound requests are capped at 100 each. Presence uses a database heartbeat with a 90-second online window, a 30-second visible-page heartbeat, and member-only room visibility. This is a single-instance foundation; shared Redis presence/rate limiting and cross-instance events are not connected. The independent Tauri client has account, profile, and room/invite flows through a narrow Rust HTTP command surface; its cookie jar stays in process memory. API/web typechecks, Drizzle migration consistency, Next production build and Rust formatting passed on 2026-11-30. Cargo lock generation and native build remain unavailable. PostgreSQL migrations have not been applied because Docker is unavailable, so database-backed behavior remains unverified. Android is not started.

**Current task:** Validate all migrations and account/friend/presence/room/chat/playback behavior against PostgreSQL when Docker is available. Review low-bandwidth SSE recovery and multi-instance limits. Continue the desktop client against stable shared contracts and resolve only metadata/packages that fit the user's small-download limit.

**Pending:** Finish Phase 0 infrastructure checks when Docker/Turbo are available; apply and verify database-backed accounts, friends, presence, rooms, chat, profile edits and playback; verify chat push/reconnect behavior; build and verify the Tauri client; then start Android. See [remaining](REMAINING.md) and [next steps](NEXT_STEPS.md).

**Issues and blockers:** Docker and Flutter are unavailable. Turbo is still not installed because its Windows binary download timed out. Desktop lock generation remains unresolved because offline crates.io metadata is missing; the web/API workspace excludes the desktop package. Live email delivery needs Resend configuration; local manual verification links are available only with the explicit development setting. See [issues](ISSUES.md) and [blockers](BLOCKERS.md).

**Checks:** API/web TypeScript checks, Drizzle migration consistency through 0006, Next production build, `git diff --check`, and `cargo fmt --check` passed on 2026-11-30. No tests were added or run for the social/chat-push slice. PostgreSQL migration application, account/email/friend/presence/room/chat/playback runtime behavior, Compose, CI, desktop/mobile builds, browser interaction and visual accessibility remain unverified. No desktop packages or crates were installed. Toolchain findings are in [TOOLCHAIN.md](development/TOOLCHAIN.md).

**Latest relevant commit:** See `git log -1` for the latest committed milestone; this file is maintained in the same commit as its changes.
