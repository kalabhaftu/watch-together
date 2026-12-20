# Selecting a queued video

The web queue offers Load beside each playable row. It sends an optional queue item ID to the existing authenticated endpoint.

- `POST /rooms/{roomId}/queue/next` with `{ expectedRevision }` advances to the next item and starts playback.
- The same endpoint with `{ expectedRevision, itemId }` loads that queued item at the start and leaves it paused. Next subsequently advances from the selected item.

The API checks ownership, revision and room membership inside the existing transaction. The ID is matched against the room’s queue. Catalog entries still cannot play, and library entries require a matching current private-media share. There is no migration. Desktop clients can retain the original request body.

API typecheck and Web production build passed. Signed-in UI and playback behavior require manual verification.
