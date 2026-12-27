# Shared-browser diagnostic cleanup preflight

## Decision

Browser diagnostics require the authenticated room-deletion route before creating any guests or rooms. An anonymous request to a fixed sentinel room must receive 401. This establishes route availability only. Each diagnostic still checks ownership and confirms deletion before clearing its guest account.

Older APIs can return 404 for room deletion. Diagnostics now stop before creating resources in that case and retain recovery information if cleanup fails.

## Verification

JavaScript and shell syntax checks passed. The staging API at `9f243ea` returned 404 for the anonymous deletion route probe. The full browser diagnostic was not run against that revision. The newer API and its database migrations must be staged before verifying the complete flow.
