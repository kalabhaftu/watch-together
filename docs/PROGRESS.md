# Progress

Last updated: 2026-11-30. Canonical project status.

**Current milestone:** Phase 1 — API and web foundation, in progress; Phase 0 local infrastructure validation remains incomplete. No milestone completion percentage is claimed.

**Product status:** The Next.js early-development home checks API liveness and database readiness through a same-origin route; web typecheck and production build pass, but browser behavior is unverified. The NestJS/Fastify API has PostgreSQL/Drizzle connection management, readiness handling, an initial users/profiles/sessions/auth-challenges schema and migration, plus bounded password/token crypto primitives. API typecheck and Drizzle migration generation/consistency checks pass. Docker is unavailable, so migration application and database readiness have not been exercised against PostgreSQL. Account endpoints, rooms, messaging, media and production infrastructure are not implemented. A separate Tauri 2/React/Vite PC shell has a native runtime-info command, but has no workspace lock entry or Cargo lockfile and has not been built. Android is not started. Git, architecture, initial branding and shared design tokens are in place.

**Current task:** Start PostgreSQL when Docker is available, apply and inspect the identity migration, then implement server-side registration, email verification, sessions and profiles with a matching web flow. Keep the OSS room/player code as a selective source for later web room and playback milestones. Keep desktop package resolution deferred until registry bandwidth allows.

**Pending:** Finish remaining Phase 0 infrastructure checks when Docker/Turbo are available; continue Phase 1 through persistent identity and profiles. See [remaining](REMAINING.md) and [next steps](NEXT_STEPS.md).

**Issues and blockers:** Docker and Flutter are unavailable. Turbo is still not installed because its Windows binary download timed out. The web dependency lock now resolves and its typecheck/build pass. See [issues](ISSUES.md) and [blockers](BLOCKERS.md). No external credentials are needed for current development.

**Checks:** `pnpm check` passed before the latest UI/client edits. Direct local API and web TypeScript checks, Next production build, Drizzle migration generation/consistency checks, and `git diff --check` passed on 2026-11-30. API tests were not rerun after readiness integration. PostgreSQL migration application/readiness, Compose, CI execution, desktop/mobile builds, browser behavior and visual accessibility remain unverified. No packages were installed for the desktop client. Toolchain findings are in [TOOLCHAIN.md](development/TOOLCHAIN.md).

**Latest relevant commit:** See `git log -1` for the latest committed milestone; this file is maintained in the same commit as its changes.
