# Room buffering pauses

The room owner can enable a default-off policy in room settings. A signed-in Web member’s native video reports sustained buffering after 2.5 seconds. The API checks membership, a recent room presence lease, the current playing revision and the room policy while holding the room lock.

A successful report pauses the authoritative timeline and publishes a snapshot. The room has a one-minute cooldown. Playback resumes through the normal authorized play control. Clients cannot use this endpoint to seek or change other playback settings.

Guest, embedded, host-stream and native clients do not report buffering. The Web policy refreshes while the page is visible. Migration 0096 adds the policy and cooldown timestamp. API and Web typechecks and builds, migration consistency and Web asset budgets passed. Multi-client behavior remains unverified.
