# ADR 0026: Private exact-username friend search

Date: 2026-12-02
Status: accepted.

## Context

The Friends page currently asks people to enter a handle when sending a request. The product brief calls for username discovery, while its privacy requirements favor keeping account discovery private by default. Profiles do not have a discoverability setting, and a prefix directory would make account enumeration broader than the existing exact-handle workflow.

## Decision

- Require an authenticated, email-verified account and accept an exact 3–24 character username. Normalize case and an optional leading `@`; do not support prefixes or directory browsing.
- Return at most one result with only the account ID, username, and display name. Do not return email, bio, presence, or custom status.
- Hide the caller's own account, unverified accounts, existing friends, pending requests in either direction, and accounts blocked in either direction behind the same empty result.
- Rate-limit valid lookups to 30 per account per minute in the API process. The Next.js proxy uses same-origin session cookies and no-store responses.
- Search results are informational only. Friend-request creation continues to recheck blocks and relationships transactionally.

## Consequences

The web and Tauri Friends screens can search an exact handle before sending a request without exposing a general user directory. Search remains available only when an account knows the target handle. Identical empty responses do not guarantee constant-time behavior. The process-local limit is not shared across API replicas. PostgreSQL privacy filtering, browser interaction, and desktop runtime still require verification; no account discoverability toggle exists yet.
