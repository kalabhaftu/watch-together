# Explicit room deletion

## Decision

The room owner can permanently delete a room after typing DELETE in Web. The API checks the current owner and membership while holding the room update lock. The transaction removes the room and its dependent records, including room notifications and invitations. Account deletion uses the same locked teardown.

After commit, the API revokes room event subscriptions and requests LiveKit and shared-browser cleanup. External cleanup is best effort. A failed supervisor stop can leave a worker until its lease expires or an operator recovers it. LiveKit tokens can remain valid until their expiry if the provider is unreachable. The API logs cleanup failures. Account-owned library files and unrelated conversations remain intact. Orphaned attachment files are handled by the existing storage reconciler.

## Verification and limits

API and Web typechecks passed. Live deletion, concurrent ownership changes and external cleanup remain unverified. Desktop and Android do not expose deletion yet. No deployment was performed.
