# Private room links

## Decision

Room owners can set, rename or clear a globally unique short link. Slugs contain 3–48 ASCII letters, digits and single separating hyphens and are stored in lowercase. The API enforces ownership under the room lock and the database enforces uniqueness.

The Web `/r/<slug>` route resolves only for authenticated current room members and redirects to the existing UUID room URL. It does not grant membership or bypass invitations and passwords. Missing links and links for other rooms return the same unavailable response. Renaming or clearing releases the slug for reuse, so a previously shared link can later refer to a different room if the recipient is a member of that room too.

## Verification and limits

API and Web typechecks and Drizzle consistency passed. Migration 0076 must be applied before starting the updated API. Live authorization, uniqueness races, login return and clipboard behavior remain unverified. Desktop and Android do not expose link management.
