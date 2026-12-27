# Playback request replay

Web, desktop and Android playback commands carry a random version 4 UUID. After a transport failure, the client retries once with the same ID. The API rechecks room access and command permissions before looking up a receipt. Reusing an ID with a different command returns a conflict. A matching replay returns the current playback snapshot without applying the command again.

Queue selection and advancement use the same replay mechanism after rechecking ownership. The receipt includes whether a specific item was selected or the next item was requested. Web and desktop also retry temporary gateway failures with the same ID. Desktop TypeScript and offline Rust checks passed. Live desktop replay remains unverified.

Receipts are written in the same room-locked transaction as the command. Each room retains up to 256 receipts. Receipts older than 24 hours are removed when that room next processes an identified command. Account deletion cascades to member receipts. Guest receipts use a hash derived from the validated guest token and never store the token. Older clients may omit the ID and retain revision-conflict behavior.

Apply migration 0090 before starting the updated API. Source checks do not establish PostgreSQL replay behavior, concurrent delivery, or live network recovery.
