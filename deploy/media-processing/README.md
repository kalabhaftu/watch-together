# Isolated media processing

The staging API can store original uploads while `MEDIA_PROCESSING_ENABLED=false`. Enabling processing also requires the BullMQ coordinator and the network-disabled FFmpeg processor. The [Compose configuration](compose.yml) uses the API's PostgreSQL and Redis endpoints for the coordinator, and exposes no ports. The processor receives only its input and IPC mounts, runs without networking or Linux capabilities, and has CPU, memory and process limits.

## Host preparation

Use a Linux host with rootful Docker Compose. The coordinator uses host networking so the existing loopback database and Redis addresses work. The media path must be the API's persistent path and writable by the API account. Keep the IPC directory private, outside web roots, and on a filesystem with enough space for derived output. The upload source and `.processing-input` must share a filesystem because the coordinator stages source files with hard links.

Set `WATCH_MEDIA_UID` and `WATCH_MEDIA_GID` to the API storage owner's numeric IDs. Set `WATCH_MEDIA_RELEASE` to a unique release tag. Set `MEDIA_PROCESSING_IPC_PATH` to an absolute private directory. Create that directory and its `cancel` and `outbox` children with the same owner and mode 0700. The media path must already exist. The API environment file must contain valid `DATABASE_URL`, `REDIS_URL`, `MEDIA_STORAGE_PATH` and `MEDIA_STORAGE_LIMIT_BYTES`. Do not print the resolved Compose configuration, which contains credentials.

On the Linux host, run the read-only preflight from the release checkout after exporting the release and UID/GID values. Use the absolute path of the protected API environment file.

```sh
node scripts/media-processing-preflight.mjs --env-file /opt/watch/.env
```

The preflight checks configuration, directory ownership and permissions, path separation, available space and the input filesystem when it exists. It does not connect to PostgreSQL or Redis, create directories, build images, or prove hard-link support. Inspect the reported space and verify container health after activation.

The processor accepts optional `MEDIA_HLS_<PROFILE>_VIDEO_BPS` and `MEDIA_HLS_<PROFILE>_AUDIO_BPS` targets for 144P, 240P, 360P, 480P, 720P and 1080P. `MEDIA_HLS_SEPARATE_AUDIO_BPS` controls separate audio tracks. Values are integer bits per second. Video targets must increase across profiles. Invalid values prevent processor startup. The defaults are listed in [the environment example](../../.env.example). Changes affect newly processed media.

Video ranges are 80,000–300,000 for 144P, 120,000–600,000 for 240P, 200,000–1,200,000 for 360P, 350,000–2,000,000 for 480P, 700,000–4,000,000 for 720P and 1,500,000–8,000,000 for 1080P. Audio rates must be between 32,000 and 256,000.

The Compose file can be checked without starting services using `docker compose --env-file /opt/watch/.env -f deploy/media-processing/compose.yml config --quiet` after exporting the three `WATCH_MEDIA_*` values and the IPC path. Build the images only when the required image and package downloads are authorized. The processor image installs FFmpeg and can exceed a small download allowance.

## Activation and recovery

Build from the exact release checkout with `docker compose --env-file /opt/watch/.env -f deploy/media-processing/compose.yml build`. Start with the same command ending in `up -d` and inspect service health and the processor's running state. The environment exports must remain set for subsequent Compose commands. Do not enable the API flag until the coordinator and processor are healthy and their mounts and resource limits have been inspected.

After enabling the flag and restarting the API, verify a small authorized upload progresses to ready, plays from its HLS master, exposes separate audio when available, and can be canceled or retried. Check quota enforcement and cleanup. If a gate fails, disable the API flag and restart the API. Drain or cancel active jobs before stopping the containers. Preserve media and database state for recovery.

The staging VPS currently has processing disabled. Images and end-to-end processing have not been verified there. See [ADR 0200](../../docs/decisions/0200-media-processing-dispatch.md).
