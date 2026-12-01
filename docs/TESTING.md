# Testing

Testing is a release requirement. Record commands, environment and results; a compile check alone does not prove a feature works.

## Verified now

| Scope | Command or exercise | Result | Limit |
| --- | --- | --- | --- |
| Repository foundation | `pnpm run check` | Passed | Checks required files and generated token drift only |
| API | `pnpm --filter @watch/api test` | Passed: TypeScript build and 10 Vitest cases | Covers liveness response, missing readiness route, and port parsing only |
| API HTTP process | Start API, request `http://127.0.0.1:3001/health/live` | Returned `{"status":"ok"}` | Single local process; no dependency readiness, auth or multi-user flow |
| Windows prerequisite script | Run normally and with an empty `PATH` | Reported tools and nonzero status for missing required tools | Presence does not verify SDKs or service readiness |
| API source and migrations | `pnpm --filter @watch/api typecheck`; `pnpm --filter @watch/api build`; `pnpm --filter @watch/api db:check` | Passed on 2026-12-01 after adding the encrypted asynchronous email outbox, one-time password recovery, session revocation, and profile-backed Data Saver settings; Drizzle consistency passed through migration 0014 | No tests or PostgreSQL migration were run; email delivery/retries remain runtime-unverified, and the 250 ms floor does not establish indistinguishable timing |
| Web source | `pnpm --filter @watch/web typecheck`; `pnpm --filter @watch/web build` | Passed on 2026-12-01 after adding request/reset password forms, strict proxy validation, splitting the account screen by profile/presence/status/playback responsibilities, and splitting room proxy request validation/response normalization; all current routes built | Browser recovery, HLS interaction, HLS host CORS, settings persistence, API integration and visual accessibility remain unverified |
| Desktop source metadata | `cargo fmt --check --manifest-path apps/desktop/src-tauri/Cargo.toml`; `cargo metadata --no-deps --offline --manifest-path apps/desktop/src-tauri/Cargo.toml --format-version 1` | Rust formatting passed on 2026-12-01 after adding the shared Data Saver account command and extracting shared validation; room/direct chat, presence privacy, blocking, playback, watchlists and account preference source are present | Desktop React/Tauri dependencies are not installed, so UI typecheck/build, dependency resolution, lockfile, native build and runtime remain unverified |
| Diff formatting | `git diff --check` | Passed on 2026-12-01 after password recovery and API/web/desktop module changes; desktop React UI remains uncompiled because dependencies are unavailable | Does not verify behavior |

## Not yet verified

Browser states, accessibility, API-to-web behavior, PostgreSQL migration application, database integration, auth/social/block security, account-email outbox persistence/retry behavior, room permissions, chat SSE delivery/recovery, personal/room watchlist permissions and limits, direct-message polling under runtime concurrency, cross-client workflows, desktop builds, Android builds, media and poor-network behavior remain unverified. Docker and Flutter are unavailable in the observed environment. No tests were added or run for the current social/messaging/playback/personal-watchlist source slices. Add meaningful tests with each implementation and record exact results here; never mark a feature tested just because its workspace compiles.
