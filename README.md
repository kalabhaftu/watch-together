# Watch (working name)

A cross-platform private watch-party and social entertainment system in early development. The working name and identity can change. The only working backend endpoint so far is a development API liveness check; accounts, rooms, messaging, playback, and production deployment are not implemented.

The intended clients are a Next.js web application, a locally packaged Tauri desktop application, and a Flutter Android application, all sharing a NestJS backend. See [architecture](docs/ARCHITECTURE.md), [database design](docs/DATABASE.md), [roadmap](docs/ROADMAP.md), and [feature matrix](docs/FEATURE_MATRIX.md). The original product brief is in [MASTER DEVELOPMENT PROMPT.md](MASTER%20DEVELOPMENT%20PROMPT.md).

## Current setup

Node.js and pnpm are required. From PowerShell in this directory, install dependencies and run the verified checks:

```powershell
node scripts/check-foundation.mjs
./scripts/check-prerequisites.ps1
pnpm install --frozen-lockfile
pnpm --filter @watch/api test
pnpm --filter @watch/api start
```

The API listens at `http://127.0.0.1:3001`; `GET /health/live` reports process liveness. Its test suite builds the API and exercises the Fastify endpoint and port validation. The prerequisite check reports tools found on PATH; it does not validate SDK configuration or service readiness. Web, database, desktop, and Android startup commands will be documented as those apps are implemented and verified. Local development must not require paid services. See [API setup](docs/API_SETUP.md), [testing](docs/TESTING.md), [performance](docs/PERFORMANCE.md), [costs](docs/COSTS.md), and [deployment](docs/DEPLOYMENT.md).

## Status and contributing

Start with [progress](docs/PROGRESS.md), [next steps](docs/NEXT_STEPS.md), and [blockers](docs/BLOCKERS.md). See [contributing](CONTRIBUTING.md) and [security](SECURITY.md). No screenshots or performance claims are available yet. Production deployment is not ready.

## Optional private GitHub remote

To back up this repository, create an empty private repository on GitHub without initializing a README, license, or gitignore. Copy its HTTPS or SSH URL, then from PowerShell replace the example with your URL:

```powershell
git remote add origin 'https://github.com/YOUR-USERNAME/YOUR-REPOSITORY.git'
git push -u origin main
```

The push requires GitHub authentication. Review the commits and files before pushing; `.env` and other secret files must remain untracked. No remote has been configured by this project setup.
