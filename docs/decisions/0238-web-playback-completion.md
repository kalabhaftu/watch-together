# Web playback completion

The Web native and YouTube players report an ended, non-looping source through an owner-authorized completion endpoint. The API locks the room, checks the expected revision and reuses queue selection validation. It starts the next item when one exists or pauses at the reported end position. A directly loaded source does not start the first queue item.

Identified retries use the existing playback receipt mechanism. A stale revision cannot advance a newer source. If the next item is unavailable or completion fails, Web refreshes the snapshot before attempting to pause the same revision. A newer revision is left untouched. Source consent remains specific to each device and may be required again for the next video.

API and Web production builds, Web typecheck, desktop TypeScript and Web asset budgets passed. Live multi-client playback, source consent and failure recovery remain unverified. Other clients require their own integration.
