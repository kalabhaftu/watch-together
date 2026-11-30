# Testing

Testing is a release requirement. Record commands, environment and results; a compile check alone does not prove a feature works.

## Verified now

| Scope | Command or exercise | Result | Limit |
| --- | --- | --- | --- |
| Repository foundation | `pnpm run check` | Passed | Checks required files and generated token drift only |
| API | `pnpm --filter @watch/api test` | Passed: TypeScript build and 10 Vitest cases | Covers liveness response, missing readiness route, and port parsing only |
| API HTTP process | Start API, request `http://127.0.0.1:3001/health/live` | Returned `{"status":"ok"}` | Single local process; no dependency readiness, auth or multi-user flow |
| Windows prerequisite script | Run normally and with an empty `PATH` | Reported tools and nonzero status for missing required tools | Presence does not verify SDKs or service readiness |
| API source and migrations | `pnpm --filter @watch/api typecheck`; `pnpm --filter @watch/api db:check` | Passed on 2026-11-30; Drizzle reports migration history consistent through 0011 | No tests or PostgreSQL runtime migration were run |
| Web source | `pnpm --filter @watch/web typecheck`; `pnpm --filter @watch/web build` | Custom-status settings/views, blocking UI/proxies, and shared watchlist typecheck passed; production build passed on 2026-11-30 with all current web routes | Browser behavior, API integration and visual accessibility remain unverified |
| Desktop source metadata | `cargo fmt --check --manifest-path apps/desktop/src-tauri/Cargo.toml`; `cargo metadata --no-deps --offline --manifest-path apps/desktop/src-tauri/Cargo.toml --format-version 1` | Rust formatting and manifest-only metadata checks passed on 2026-11-30; room/direct chat, presence privacy, blocking, playback, watchlist, and account settings modules are in source | No dependency resolution, lockfile, native build or runtime check |
| Diff formatting | `git diff --check` | Passed on 2026-11-30 | Does not verify behavior |

## Not yet verified

Browser states, accessibility, API-to-web behavior, PostgreSQL migration application, database integration, auth/social/block security, room permissions, chat SSE delivery/recovery, watchlist permissions and limits, direct-message polling under runtime concurrency, cross-client workflows, desktop builds, Android builds, media and poor-network behavior remain unverified. Docker and Flutter are unavailable in the observed environment. No tests were added or run for the current social/messaging/playback/watchlist source slices. Add meaningful tests with each implementation and record exact results here; never mark a feature tested just because its workspace compiles.
