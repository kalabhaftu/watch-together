# Web room message read counts

The existing room chat message heading now displays the authorized read-through count for the author's recent messages. Zero counts show Sent. Messages without a loaded count retain Sent. Counts describe the room position, not proof of reading an individual message.

The existing hook requests at most 50 recent authored messages and refreshes after room invalidations or visible-page polling. Counts are unavailable to other authors and disappear when room access is revoked. Live multi-account display and block changes remain unverified. See [ADR 0173](0173-room-message-read-positions.md).
