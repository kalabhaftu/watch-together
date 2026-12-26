# Temporary room lifecycle

## Decision

Web room creation can request a temporary room. The API sets its expiry to 24 hours after creation. Existing rooms and rooms created without the option remain permanent. Current members can read the expiry, and only the current owner can make the room permanent before it expires.

The API checks ownership and expiry under a room update lock. A periodic sweep locks and rechecks each expired room before using the existing room deletion workflow. Promotion and expiry therefore cannot both win. The sweep runs every minute and processes up to 50 rooms per pass. Expiry is not an immediate access cutoff: a due room may remain available until a sweep succeeds. Failed deletions are retried on later sweeps.

Expiry permanently removes room data and future screenings using the same cleanup behavior as explicit room deletion. External cleanup remains best effort. The lifetime is fixed from creation and does not extend on activity. Migration 0078 must be applied before running the updated API. Native clients do not yet expose creation or promotion controls.
