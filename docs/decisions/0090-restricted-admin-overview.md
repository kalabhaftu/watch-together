# 0090 Restricted administration overview

## Decision

The API provides a read-only overview at `GET /admin/overview`. Access requires an authenticated, verified, non-guest, non-deleted account whose UUID appears in the server-only `ADMIN_USER_IDS` comma-separated allowlist. Missing or malformed configuration denies access. The API checks current account eligibility on each request.

The overview reports the number of stored rooms, unexpired database sessions marked running, and tracked media-library original, subtitle and derived bytes. The totals exclude pending uploads, profile photos, message attachments, orphan files and filesystem overhead. Browser session counts reflect database state and do not prove worker health. No private messages, account details or provider credentials are returned.

The Web `/admin` page uses a same-origin proxy and clears previous totals while refreshing. The allowlist is configured on the API host and requires an API restart to change.

## Limits

This is a read-only first step. User and room management, report escalation, service health, storage limits, feature flags and browser termination remain unimplemented. Verify authorization and totals against the target runtime before relying on the overview.
