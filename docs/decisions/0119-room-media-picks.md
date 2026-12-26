# Curated room media picks

## Decision

Room owners can select and order up to 30 existing room watchlist items as room picks. Members can view picks and suggest supported links to the queue. Owners can add supported links directly. Metadata-only links cannot be queued.

The API checks membership and ownership under the room lock. Updates require the current revision. Removing a selected watchlist item advances the revision and removes its pick through a same-room foreign key. An empty selection leaves the existing built-in catalog available. No external lists are fetched.

## Verification and limits

Migration 0077 is required before starting the updated API. API/Web typechecks and Drizzle consistency passed. Live authorization, concurrent edits and queue actions remain unverified. Picks are available on a separate Web page linked from the room watchlist. Desktop and Android do not yet expose picks.
