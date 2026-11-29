# Watch (working name)

A planned cross-platform private watch-party and social entertainment system. This repository is at the foundation stage: no end-user application, API, media service, or production deployment is implemented yet. The working name and identity can change.

The intended clients are a Next.js web application, a locally packaged Tauri desktop application, and a Flutter Android application, all sharing a NestJS backend. See [architecture](docs/ARCHITECTURE.md), [database design](docs/DATABASE.md), [roadmap](docs/ROADMAP.md), and [feature matrix](docs/FEATURE_MATRIX.md). The original product brief is in [MASTER DEVELOPMENT PROMPT.md](MASTER%20DEVELOPMENT%20PROMPT.md).

## Current setup

Node.js is required to run the current foundation check. From PowerShell in this directory:

```powershell
node scripts/check-foundation.mjs
./scripts/check-prerequisites.ps1
```

The prerequisite check reports tools found on PATH; it does not validate SDK configuration or service readiness. The workspace configuration reserves paths for future applications and packages; there are no installable application packages yet. Application startup, database migration, mobile and desktop build commands will be documented as they become available and verified. Local development must not require paid services.

## Status and contributing

Start with [progress](docs/PROGRESS.md), [next steps](docs/NEXT_STEPS.md), and [blockers](docs/BLOCKERS.md). See [contributing](CONTRIBUTING.md) and [security](SECURITY.md). No screenshots or performance claims are available yet. Production deployment is not ready.
