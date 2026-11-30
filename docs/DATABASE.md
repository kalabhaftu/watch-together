# Database design

Status: initial identity schema and generated migration added 2026-11-30; not applied or runtime-verified because Docker is unavailable. PostgreSQL is the durable source of truth; Redis is for recoverable coordination, cache, jobs and presence. Validate each domain's exact columns, constraints, retention and migration against the implementation and security review before use.

The current source schema in `apps/api/src/database/schema.ts` defines users, profiles, opaque sessions and one-time email/password challenges. Session and challenge token-hash columns are present, and bounded password/token crypto primitives exist, but no account flow issues or verifies these tokens yet. `apps/api/drizzle/0000_identity-foundation.sql` is generated from that schema. Generate future changes with Drizzle Kit and review the SQL; apply migrations explicitly with `db:migrate` after PostgreSQL is available. The API's `/health/ready` route checks the connection without returning database details. The API pool bounds connection establishment to 5 seconds and statement/query execution to 10 seconds. A successful TypeScript check does not verify the database or migration at runtime.

## Domain relationships

All primary keys should be opaque identifiers. Foreign keys and indexes below describe the intended relationships, not deployed tables. UTC instants use `timestamptz`; clients display local time. Prefer explicit constraints to application-only assumptions.

| Domain | Planned entities and relationships | Important constraints and indexes |
| --- | --- | --- |
| Identity | User has one profile and settings; user has many sessions and registered devices. Verification and reset challenges belong to a user. | Unique normalized email and username; store password hashes and only hashes of secret session/challenge tokens; index expiry and revocation lookups. A device record alone never authenticates a request. |
| Social | Friend request has sender and recipient; friendship links two users; block has blocker and blocked user. | Disallow self-relations; canonicalize a friendship pair and enforce uniqueness. Create or accept requests transactionally and enforce block rules for both users. |
| Rooms | Room has an owner, members and invitations. Membership links a user to a room with a role; invitations are scoped to one room and may expire, be revoked or have limited uses. | Unique room/user membership; index membership by user and room. Store invitation token hashes; redemption must atomically check expiry, limits and authorization. Ownership transfer and membership changes need transactions. |
| Conversations | Conversation has members and messages; messages have sender, reactions, receipts and attachment references. | Index messages by conversation, creation time and ID; scope all reads and writes to authorized membership. Use uniqueness for reaction and receipt identities; attachment access must be independently authorized. |
| Playback | Room has a queue, watch sessions and current playback snapshot. Snapshots carry an ordered revision, source, position, state, rate and server timestamp. | Serialize or compare-and-swap snapshot changes per room; reject stale revisions. Queue order must remain deterministic and changes must be transactional. Reconnect reads an authorized snapshot. |
| Library | Media asset belongs to an owner, with renditions and subtitle tracks. Processing jobs reference assets; watchlists and history link users to media. | Storage keys are private and generated, not client-controlled paths. Index owner, processing state and asset references. Enforce ownership, quota and deletion rules; job state needs idempotency. |
| Notifications | Notifications belong to a recipient and may reference an authorized event or resource. | Index recipient and cursor order; do not make a notification an authorization grant. |
| Browser and audit | Browser sessions belong to an owner and room and have lifecycle and expiry. Audit events identify actor, action, time and affected resource where appropriate. | Session lifecycle must tolerate worker failure and cleanup. Audit data must avoid secrets and private message contents; define retention and access before recording. |

Access controls are checked for the authenticated actor on each operation, including socket subscriptions; a foreign key or possession of an identifier is not authorization. Data involving room roles, guest access, direct messages and account deletion needs explicit product and security decisions before migration.

## Transaction and query rules

Use Drizzle migrations, reviewed in version control and applied explicitly. Never run destructive production changes automatically. Use constraints and transactions for multi-row operations, including room ownership, friendship acceptance, invitation redemption and playback updates. Design retries to be safe, particularly when an acknowledgment is lost. Index foreign keys and the actual access paths, then confirm query plans against representative data rather than adding every possible index in advance.

Use stable keyset pagination, for example `(created_at, id)` with a unique tie-breaker and an opaque, validated cursor. Define sort order, direction and behavior when records are removed for each endpoint. A cursor is not an access token; authorization is repeated on every request.

## Lifecycle and recovery

Development seeds must use explicitly synthetic accounts and locally generated credentials, never real secrets. Define retention and deletion semantics for each domain before collecting personal data, including the treatment of shared messages, room ownership, attachments, backups and audit records. Account export and deletion must include dependent storage and asynchronous jobs. Backup, restore, retention enforcement and deletion procedures are not implemented or tested; production readiness requires documented procedures and a successful restore exercise. A database snapshot alone does not back up object storage.
