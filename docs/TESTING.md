# Testing

Testing is a release requirement. Record commands, environment and results; a compile check alone does not prove a feature works.

## Verified now

| Scope | Command or exercise | Result | Limit |
| --- | --- | --- | --- |
| Repository foundation | `pnpm run check` | Passed | Checks required files and generated token drift only |
| API | `pnpm --filter @watch/api test` | Passed: TypeScript build and 10 Vitest cases | Covers liveness response, missing readiness route, and port parsing only |
| API HTTP process | Start API, request `http://127.0.0.1:3001/health/live` | Returned `{"status":"ok"}` | Single local process; no dependency readiness, auth or multi-user flow |
| Windows prerequisite script | Run normally and with an empty `PATH` | Reported tools and nonzero status for missing required tools | Presence does not verify SDKs or service readiness |
| API source and migrations | `pnpm --filter @watch/api typecheck`; `pnpm --filter @watch/api build`; `pnpm --filter @watch/api db:check` | Typecheck/build and Drizzle consistency passed on 2026-12-01 through migration 0018 after adding targeted room invitations | No tests or PostgreSQL migration were run; notification lifecycle, mention filtering/cleanup, targeted-invitation permissions/expiry/block cleanup, TMDB live requests, account/database behavior, history persistence/ownership/retention and email delivery/retries remain runtime-unverified, and the 250 ms floor does not establish indistinguishable timing |
| Web source | `pnpm --filter @watch/web typecheck`; `pnpm --filter @watch/web build` | Passed on 2026-12-01 after the targeted room-invitation UI, room mentions, discovery, the same-origin API proxy, and playback EventSource-hook extraction; all current routes built | No tests or browser run; notification, mention, and invitation behavior, TMDB configuration, proxy/provider behavior, playback SSE browser behavior, logo and image rendering, attribution layout, watchlist integration, and visual accessibility remain unverified; history URLs may contain sensitive query values |
| Desktop source formatting | `cargo fmt --check --manifest-path apps/desktop/src-tauri/Cargo.toml` | Passed on 2026-12-01 after the targeted-invitation commands; offline manifest/lock metadata also passed; these do not typecheck React UI | No tests ran; desktop UI typecheck/build, crate availability, native build and runtime remain unverified; fullscreen, notification interaction, command-palette keyboard behavior, tray lifecycle, and room-mention/targeted-invitation interaction have not been exercised |
| Diff formatting | `git diff --check` | Passed on 2026-12-01 after adding targeted room invitations | Does not verify behavior; PostgreSQL/browser behavior and desktop UI/native runtime remain unverified |

## Not yet verified

Browser states, accessibility, API-to-web behavior, PostgreSQL migration application, database integration, auth/social/block security, account-email outbox persistence/retry behavior, Tauri reset-request/email delivery and browser reset handoff, Tauri friend-list/request/presence behavior, fullscreen interaction/runtime, watch-history ownership/progress/retention/removal/clear, room permissions, chat SSE delivery/recovery, personal/room watchlist permissions and limits, direct-message polling under runtime concurrency, cross-client workflows, desktop builds, Android builds, media and poor-network behavior remain unverified. Docker and Flutter are unavailable in the observed environment. TMDB discovery has no configured token and has not been exercised against a live provider or browser; saved-catalog queue protection is source-verified only. No tests were run for the private watch-history, Tauri reset-request, Tauri friends/cinema, playback SSE, direct-message contracts, blocked-account modules, Tauri room-domain, Friends-hook, toast-provider, discovery, or account-controller source slices. Do not mark a feature tested just because its workspace compiles.
