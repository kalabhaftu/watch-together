# Web and API release artifacts

The **Package Web and API release** GitHub Actions workflow runs only on manual dispatch. Select the committed ref to package. It builds Web and API on Linux and uploads a seven-day artifact to the workflow run. It does not connect to a VPS, change services, run migrations, or deploy anything. The existing build workflow remains responsible for routine build checks.

## Contents and reproducibility

The bundle contains the committed Web/API source, shared packages, scripts, patch files, workspace manifest and lockfile, API output, Next.js output, public assets, and versioned SQL migrations. It includes a commit and tool-version record. A separate SHA-256 file covers the archive. Environment files, key files and database dumps are excluded. The workflow does not receive application secrets. Review source changes for accidentally committed secrets before dispatch.

The build uses the committed lockfile, Node 26 and the repository-pinned pnpm version. Socket.IO is enabled at build time. The archive order and timestamps are normalized. The hosted runner image, Node patch release and Next.js build output can vary, so independent builds are not guaranteed to be byte-identical. The recorded digest identifies the particular artifact.

This is a source-and-build bundle, **not** a self-contained executable. It excludes `node_modules` and the browser supervisor, gateway, TURN, media workers, infrastructure and server configuration. Use the matching Linux architecture and a compatible Node 26 and pnpm 11.25.0 installation. Dependency installation requires registry access and the frozen lockfile. Development dependencies are needed for the documented migration command.

## Stage and activate manually

1. Download the artifact from the trusted workflow run. Verify the selected commit and compare the archive with its SHA-256 file before extraction. A checksum from the same download detects corruption and does not independently authenticate the publisher.
2. Extract into a new, versioned release directory. Never extract over the running release. Inspect `RELEASE-METADATA.txt` and install from the release root with `pnpm install --frozen-lockfile`. Keep secrets in the existing protected service environment files outside the release. Verify disk space, ownership, runtime versions, and API/Web configuration.
3. Review the migration SQL and journal against the active database. Take and validate a private backup before applying any migration, following [database recovery](DATABASE_RECOVERY.md). Back up media separately. Run `pnpm --filter @watch/api db:migrate` from the release root only with the intended protected `DATABASE_URL`. A migration changes shared state and is never run by the packaging workflow.
4. Record the current service definitions and release paths. Coordinate API and Web activation using the existing systemd overrides and reverse-proxy configuration described in the [VPS staging handoff](VPS_STAGING_HANDOFF.md). The API starts with `pnpm --filter @watch/api start` and Web with `pnpm --filter @watch/web start` from the release root. Preserve existing service users, environment files, ports and routing. A shared-browser release may also require separately coordinated supervisor and worker changes.
5. After activation, check Web `/api/ping`, API readiness, WebSocket upgrades and any changed workflows. Keep the previous release and its service configuration until the new version has been verified. This workflow provides no runtime verification.

## Rollback limits

If the new application fails, use the recorded service overrides to select the previous release, reload systemd and restart the affected services under the approved operational procedure. Check readiness and confirm the active working directories. Revert any proxy changes separately using the saved configuration and validate Nginx before reload.

Application rollback does not reverse migrations or recover data. Confirm the old code is compatible with the new schema before restarting it. If it is not, stop writes and follow the reviewed recovery plan using an isolated restore first. Database restoration can discard writes since the backup and must be coordinated with media recovery. The artifact contains neither a backup nor an automatic down-migration.
