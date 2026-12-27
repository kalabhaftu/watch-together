# Friends-only room joins

## Decision

Room owners can enable `friendsOnly` through the authenticated room join-permissions API. New members must be friends of the current owner when joining by link, targeted invitation or guest promotion. Existing members retain access. Friendship removal does not automatically remove room membership.

Anonymous guest access is disabled while the setting is enabled. Enabling it removes existing anonymous guest sessions in the same transaction. New guest-enabled invitations are rejected while the setting is on. The room lock, ban, password and capacity checks still apply.

Migration 0086 defaults existing rooms to open joining. The Web proxy and typed client are available for the room settings interface. The setting is not yet connected to a visible Web control.

## Verification

API build, Web typecheck and Drizzle migration consistency passed. Database application and live permission, guest revocation and ownership-transfer behavior remain unverified.
