# Blockers

- **Local infrastructure verification:** Docker is not on PATH. Install and start Docker Desktop with Compose to validate the development database and Redis services. No credentials are needed. The Compose draft is not verified.
- **Android verification:** Flutter and Dart are not on PATH. Install Flutter stable and configure the Android SDK before the Android milestone. The SDK and native device/emulator setup remain unverified.
- **Desktop verification:** Windows native prerequisites and packaging have not been checked; Rust being present does not establish that a Tauri build works.
- **Desktop dependency resolution:** `apps/desktop` is temporarily excluded from the pnpm workspace and has no pnpm importer or Cargo lockfile. Desktop dependency resolution/install has not completed; rejoin and resolve the pinned packages when registry bandwidth permits.
- **Turbo workspace pipeline:** Its Windows binary download remains too slow to complete. The workspace config exists, but Turbo task execution is unverified. Retry the 2.11.13 binary install when registry throughput permits.
- **Database runtime verification:** Docker is unavailable, so the generated auth, room, queue, and playback migrations have not been applied and `/health/ready` has not been checked against PostgreSQL. The API typechecks, but persistence and HTTP behavior are not runtime-verified.
