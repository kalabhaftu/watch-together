# Watch (working name)

A cross-platform private watch-party and social entertainment app in early development. The working name and identity can change. Account registration, verification, password recovery, profile, private-room, friend, presence, chat, watchlist, and playback flows are implemented in web/API source. Room chat uses authenticated SSE wake-ups with a 60-second delta recovery poll. The independent Tauri client has account, profile, room, and shared playback-preference flows in source. Database-backed behavior and browser/native runtime behavior still need verification; Android has not started.

The intended clients are a Next.js web application, a locally packaged Tauri desktop application, and a native Kotlin/Jetpack Compose Android application, all sharing a NestJS backend. See [architecture](docs/ARCHITECTURE.md), [database design](docs/DATABASE.md), [roadmap](docs/ROADMAP.md), and [feature matrix](docs/FEATURE_MATRIX.md). The original product brief is in [MASTER DEVELOPMENT PROMPT.md](MASTER%20DEVELOPMENT%20PROMPT.md).

## Current setup

Node.js 24–26 and pnpm 11.25.0 are required. From PowerShell in this directory, install the web/API workspace and run the source checks:

```powershell
node scripts/check-foundation.mjs
./scripts/check-prerequisites.ps1
pnpm install --frozen-lockfile
pnpm --filter @watch/api typecheck
pnpm --filter @watch/api db:check
pnpm --filter @watch/web typecheck
pnpm --filter @watch/web build
```

Start the API and web app in separate PowerShell windows:

```powershell
pnpm --filter @watch/api build
pnpm --filter @watch/api start
```

In another PowerShell window, run:

```powershell
pnpm --filter @watch/web dev
```

The API listens at `http://127.0.0.1:3001`, and the web app at `http://localhost:3000`. PostgreSQL is required for accounts, friends, presence, rooms, chat and playback. The last recorded isolated database check applied migrations 0000–0044; current database state has not been rechecked. Docker Desktop 29.10.2 is running; the local PostgreSQL 17.12 and Redis 7.4.12 Compose containers report healthy. Keep migrations on an isolated database; the existing `watch` database is legacy state. Email verification and password recovery can use the explicit development-link setting. The independent Tauri desktop client is outside the root workspace and has its own resolved lockfiles; desktop dependencies are installed; its TypeScript no-emit check and Vite production build pass, while native Tauri packaging and runtime remain unverified. Local development must not require paid services. See [API setup](docs/API_SETUP.md), [testing](docs/TESTING.md), [blockers](docs/BLOCKERS.md), [performance](docs/PERFORMANCE.md), [costs](docs/COSTS.md), and [deployment](docs/DEPLOYMENT.md).

## Status and contributing

Start with [progress](docs/PROGRESS.md), [next steps](docs/NEXT_STEPS.md), and [blockers](docs/BLOCKERS.md). See [contributing](CONTRIBUTING.md) and [security](SECURITY.md). No screenshots or performance claims are available yet. Production deployment is not ready.

## Optional private GitHub remote

To back up this repository, create an empty private repository on GitHub without initializing a README, license, or gitignore. Copy its HTTPS or SSH URL, then from PowerShell replace the example with your URL:

```powershell
git remote add origin 'https://github.com/YOUR-USERNAME/YOUR-REPOSITORY.git'
git push -u origin main
```

The push requires GitHub authentication. Review the commits and files before pushing; `.env` and other secret files must remain untracked. No remote has been configured by this project setup.
