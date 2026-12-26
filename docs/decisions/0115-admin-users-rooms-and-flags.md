# Administrative users, rooms and feature flags

## Decision

Web-only administration supports username-prefix search and revocation of a different account's current Watch sign-in sessions. Revocation requires a reason and records the actor, target and number of sessions revoked. Existing external media connections may continue until their own credentials expire.

Administrators can search rooms by name and suspend new joins. Suspension is separate from the room owner's lock. Existing members and guest sessions retain access. Direct and targeted invitations, guest redemption and guest promotion check the platform suspension while holding the room lock. Suspension changes require a reason and retain an audit event after room or account deletion.

Two flags control new room creation and new media-library upload sessions. Existing rooms and upload sessions remain available. The upload flag does not affect profile photos, message attachments or subtitle uploads. Flags default to enabled. Changes require a reason and current revision and write an audit event. Creation and flag changes use a shared PostgreSQL advisory lock to serialize policy changes with new resources.

## Verification and limits

API and Web typechecks and builds passed, as did Drizzle consistency. Migration 0073 must be applied before the updated API starts. Live authorization, session revocation, room joins, flag enforcement and audit persistence require the target environment. No deployment was performed.
