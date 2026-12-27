# Playback request replay

Web playback commands carry a random version 4 UUID. After a transport failure, the client retries once with the same ID. The API rechecks room access and command permissions before looking up a receipt. Reusing an ID with a different command returns a conflict. A matching replay returns the current playback snapshot without applying the command again.

Receipts are written in the same room-locked transaction as the command. Each room retains up to 256 receipts. Receipts older than 24 hours are removed when that room next processes an identified command. Account deletion cascades to member receipts. Guest receipts use a hash derived from the validated guest token and never store the token. Older clients may omit the ID and retain revision-conflict behavior.

Apply migration 0090 before starting the updated API. Source checks do not establish PostgreSQL replay behavior, concurrent delivery, or live network recovery.
