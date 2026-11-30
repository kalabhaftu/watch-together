# Completed work

| ID | Work | Date | Files | Verification | Commit |
| --- | --- | --- | --- | --- | --- |
| FND-01 | Initialize Git, baseline workspace and tracking | 2026-11-29 | Root configuration, `docs/`, `scripts/` | Foundation check passed; no product feature is claimed | Initial foundation commit (see Git history) |
| FND-02 | Establish initial architecture, security and design direction | 2026-11-29 | `docs/`, `assets/branding/`, `packages/design-tokens/` | Token drift check passed; visual and accessibility review pending | Initial foundation commit (see Git history) |
| FND-03 | Add Windows prerequisite discovery | 2026-11-29 | `scripts/check-prerequisites.ps1`, `README.md` | Ran with normal PATH and with an empty PATH to check the missing-required-tools exit status | See Git history |
| FND-04 | Document proposed data relationships and operational requirements | 2026-11-29 | `docs/DATABASE.md`, `README.md` | Reviewed against brief section 25; no schema, migration or recovery capability is claimed | See Git history |
| API-01 | Add API liveness and configuration foundation | 2026-11-29 | `apps/api/`, `pnpm-lock.yaml`, `pnpm-workspace.yaml` | TypeScript build and 10 Vitest cases passed; live loopback request to `/health/live` returned `{"status":"ok"}` | Current milestone commit |
| FND-05 | Resolve the web workspace dependency graph and verify its production build | 2026-11-30 | `apps/web/`, `pnpm-lock.yaml` | `pnpm check`, API/web typechecks, and Next production build passed; browser behavior remains unverified | This commit |
| WEB-01 | Add web home with API and database readiness view | 2026-11-30 | `apps/web/` | Direct TypeScript check and Next production build passed; browser behavior remains unverified | This commit |
| API-02 | Add PostgreSQL/Drizzle identity schema, migration tooling and readiness foundation | 2026-11-30 | `apps/api/`, `.env.example`, `docs/DATABASE.md` | API typecheck and Drizzle generate/check passed; Docker is unavailable, so migration application and live readiness remain unverified; tests not rerun | This commit |
| DESK-01 | Start independent Tauri 2/React/Vite desktop shell | 2026-11-30 | `apps/desktop/`, `pnpm-workspace.yaml` | Source includes a native runtime-info command; no dependency resolution or native build was run | This commit |
| WEB-02 / API-03 | Add private rooms, invitations, account web flows, synchronized playback, ordered queue and bounded room events | 2026-11-30 | `apps/api/`, `apps/web/`, `docs/` | API/web TypeScript checks, Drizzle consistency check and Next production build passed; no tests run; PostgreSQL and browser runtime remain unverified | This commit |
| WEB-03 / API-04 | Add room chat with sequence cursors and polling, plus authenticated profile editing | 2026-11-30 | `apps/api/`, `apps/web/`, `docs/` | API/web typechecks, Drizzle migration check, Next production build and diff check passed; no tests run; PostgreSQL and browser runtime remain unverified | This commit |
| DESK-02 | Connect Tauri account, profile and private-room flows to the shared API through native Rust commands | 2026-11-30 | `apps/desktop/`, `docs/` | Rust formatting and manifest-only metadata passed; no Cargo.lock, dependency resolution, native build or runtime verification | This commit |

Phase 0 as a whole remains in progress; individual entries do not imply its acceptance criteria are met.
