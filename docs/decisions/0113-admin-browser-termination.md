# Administrative shared-browser termination

## Decision

The Web administration area lists up to 100 recently updated active shared-browser sessions. An administrator can terminate a session after providing a reason. The API requires an allowlisted, verified, non-guest account and checks the request origin. Desktop and Android do not expose platform administration.

Termination locks the room and eligible account, reserves the stop, revokes outstanding gateway grants and records the request in one database transaction. The supervisor is then asked to stop the worker. Confirmed cleanup resolves pending audit records. A failed request remains recorded and the existing recovery loop retries stopping sessions. Cleanup remains available when new shared-browser sessions are disabled, provided the supervisor credentials are configured.

Audit records retain room and session identifiers after those records are deleted. The actor reference is cleared if the account is deleted. Access to the audit table is through the database; no audit browsing interface is provided.

## Verification and limits

API and Web typechecks and production builds passed, as did Drizzle migration consistency. Migration 0071 must be applied before using this feature. Live administrator authorization, supervisor termination, interrupted recovery and database audit persistence remain unverified. No deployment was performed.
