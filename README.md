<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/branding/mark-white.svg">
    <img src="assets/branding/mark-black.svg" width="80" alt="Watch icon">
  </picture>
</p>
<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/branding/wordmark-white.svg">
    <img src="assets/branding/wordmark-black.svg" width="160" alt="Watch">
  </picture>
</p>

Watch is a cross-platform watch-party and social entertainment application. It brings rooms, synchronized playback, chat, friends and shared browsing into one application.

The project is under development. Feature availability and verification vary by platform. See the [feature matrix](docs/FEATURE_MATRIX.md) and [progress tracker](docs/PROGRESS.md) for current status.

## Applications

| Component | Stack |
| --- | --- |
| Web | Next.js, React, TypeScript, Tailwind CSS |
| API | NestJS, Fastify, PostgreSQL, Drizzle ORM, Redis |
| Desktop | Tauri 2, Rust, React, Vite |
| Android | Kotlin, Jetpack Compose, Material 3, Media3 |
| Shared browser | Neko, isolated Docker workers, gateway, egress proxy and Coturn |

The API owns authentication and authorization. Clients communicate with it over HTTP and use realtime connections where supported. Shared TypeScript contracts and design tokens live in `packages/`.

## Local development

Install Node.js 24–26 and pnpm 11.25.0. PostgreSQL is required for database-backed features. Redis is used for background work. See [API setup](docs/API_SETUP.md) for configuration and service requirements.

From the repository root in PowerShell, install the workspace dependencies and check the configuration examples before starting services.

```powershell
pnpm install --frozen-lockfile
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

Configure the local database and other required values in `.env`. Keep credentials out of version control. Apply migrations only to the intended development database.

```powershell
pnpm --filter @watch/api db:migrate
pnpm --filter @watch/api build
pnpm --filter @watch/api start
```

Start the web app in another PowerShell window.

```powershell
pnpm --filter @watch/web dev
```

The default web address is `http://localhost:3000` and the API listens on `http://127.0.0.1:3001`. The API exposes its generated OpenAPI document at `/openapi.json`. See [API setup](docs/API_SETUP.md) for schema limitations and optional integrations.

### Desktop and Android

The desktop client has its own lockfiles and requires the Tauri prerequisites for your OS. See the [desktop directory](apps/desktop/) and [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/).

```powershell
Set-Location apps/desktop
pnpm install --frozen-lockfile
pnpm tauri dev
```

Android requires Java 17 and the Android SDK with platform 36. Follow the [Android build instructions](apps/android/README.md) for SDK configuration, build commands and optional push notifications.

## Repository guide

| Path | Purpose |
| --- | --- |
| `apps/web` | Web application |
| `apps/api` | API, database access and background work |
| `apps/desktop` | Independent desktop client |
| `apps/android` | Native Android client |
| `apps/shared-browser-supervisor` | Shared browser worker supervision |
| `packages` | Shared contracts and design tokens |
| `deploy` | Deployment configuration and operational guides |
| `docs` | Architecture, decisions, progress and deployment documentation |

## Documentation

- [Architecture](docs/ARCHITECTURE.md) and [database design](docs/DATABASE.md)
- [Roadmap](docs/ROADMAP.md), [next steps](docs/NEXT_STEPS.md) and [blockers](docs/BLOCKERS.md)
- [Deployment](docs/DEPLOYMENT.md) and [shared browser deployment](deploy/shared-browser/README.md)
- [Contributing](CONTRIBUTING.md), [security](SECURITY.md) and [CI](docs/CI.md)

## Third-party software and credits

Watch includes and integrates with third-party projects. Their respective licenses and notices apply.

| Project | Use |
| --- | --- |
| [WatchParty](https://github.com/howardchung/watchparty) | Reference implementation for the watch-party port. See the retained [MIT notice](licenses/third-party/watchparty-MIT.txt). |
| [Neko](https://github.com/m1k1o/neko) | Remote browser streaming and interaction |
| [LiveKit](https://github.com/livekit) | Realtime audio, video and screen sharing |
| [Coturn](https://github.com/coturn/coturn) | TURN relay for realtime connections |
| [HLS.js](https://github.com/video-dev/hls.js) and [Shaka Player](https://github.com/shaka-project/shaka-player) | Streaming media playback |
| [Socket.IO](https://github.com/socketio/socket.io) | Realtime messaging transport |
| [Hugeicons](https://github.com/hugeicons/hugeicons-react) | Interface icons |
| [Instrument Sans](https://github.com/Instrument/instrument-sans) | Web typography, distributed under the [SIL Open Font License](apps/web/public/fonts/OFL.txt) |

The application also uses open-source frameworks and infrastructure listed in the application table and package manifests. Optional integrations are documented in [API setup](docs/API_SETUP.md). Consult the relevant upstream licenses before redistributing dependencies or bundled assets.
