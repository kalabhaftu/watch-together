# Administrative audit history

## Decision

The Web administration area provides a read-only, cursor-paginated history of feature flag changes, room suspensions and resumptions, user session revocations, storage limits and browser termination requests. The API checks the administrator allowlist and current verified account eligibility before reading records.

The history contains action metadata, identifiers and administrative reasons. It excludes message content, account credentials and report text. PostgreSQL timestamps retain microsecond precision in the cursor. Migration 0084 adds chronological indexes to the five source tables.

## Verification

API and Web typechecks, API compilation and Drizzle migration consistency passed. The migration has not been applied to staging. Database query behavior and the authenticated Web interface remain unverified.
