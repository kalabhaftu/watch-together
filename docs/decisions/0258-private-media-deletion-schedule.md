# Private media deletion schedules

Owners can schedule permanent deletion of an individual private video from the Web library. The API accepts a canonical UTC timestamp between one minute and 365 days in the future, or null to remove the schedule. Scheduling is opt-in.

A bounded periodic worker claims due assets under database locks and removes files outside the transaction. Claimed deletions cannot be rescheduled. Failed or interrupted removals are retried after a five-minute lease. Manual deletion uses the same cleanup path. Migration 0100 adds the schedule and claim fields.

Desktop and Android accept the new response field. Schedule editing is currently available on Web. Live filesystem, concurrency and database behavior remain unverified.
