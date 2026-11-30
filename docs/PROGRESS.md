# Progress

Last updated: 2026-11-30. Canonical project status.

**Current milestone:** Phase 1 — API and web foundation, in progress; Phase 0 local infrastructure validation remains incomplete. No milestone completion percentage is claimed.

**Product status:** The Next.js home checks API liveness and database readiness; registration, sign-in, email verification, account viewing and sign-out use a same-origin API proxy. The NestJS/Fastify API implements those routes with hashed session/challenge tokens, HttpOnly cookies, password verification, email delivery configuration, origin checks and bounded process-local rate limits. Private rooms include member-scoped list/detail, invitation create/redeem and leave. Web/API playback source now includes owner-only revisioned controls, an ordered owner-managed queue, per-device media loading consent, drift correction and bounded authenticated SSE updates. API/web TypeScript checks, Drizzle migration consistency, and the Next production build passed. PostgreSQL migrations have not been applied because Docker is unavailable, so database-backed behavior remains unverified. The Tauri shell is separate and unbuilt; Android is not started.

**Current task:** Continue the web-first roadmap with chat/presence and profile editing, while preparing the independent desktop client to consume the stable account/room/playback API without depending on Next.js server code. Validate all migrations and account/room/playback behavior against PostgreSQL when Docker is available. Respect the user's small-download limit for desktop dependencies.

**Pending:** Finish Phase 0 infrastructure checks when Docker/Turbo are available; verify email delivery and database-backed accounts, rooms and playback; implement chat/presence and profile editing; then connect desktop to the shared API. See [remaining](REMAINING.md) and [next steps](NEXT_STEPS.md).

**Issues and blockers:** Docker and Flutter are unavailable. Turbo is still not installed because its Windows binary download timed out. Live email delivery needs Resend configuration; local manual verification links are available only with the explicit development setting. See [issues](ISSUES.md) and [blockers](BLOCKERS.md).

**Checks:** API and web TypeScript checks, Drizzle migration consistency check, Next production build, and `git diff --check` passed on 2026-11-30 for the source slices. No tests were added or run. PostgreSQL migration application, account/email/room/playback runtime behavior, Compose, CI execution, desktop/mobile builds, browser interaction and visual accessibility remain unverified. No packages were installed for the desktop client. Toolchain findings are in [TOOLCHAIN.md](development/TOOLCHAIN.md).

**Latest relevant commit:** See `git log -1` for the latest committed milestone; this file is maintained in the same commit as its changes.
