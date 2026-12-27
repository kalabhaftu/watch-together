# Room message read positions

Room memberships store a join sequence and a monotonic read sequence. Migration 0089 initializes existing memberships at the current room tail without asserting that historical messages were read. New memberships begin at the tail as well. A read marker is accepted only for a visible, non-deleted message in a room the account belongs to.

The Web client advances the marker when the chat is visible, focused and scrolled to the latest message. Requests bind to the expected account and are debounced. Room summaries include the count of visible, non-deleted messages from other users after the marker.

Authors can request read counts for up to 50 of their messages. Counts exclude the author, deleted accounts, blocked pairs and memberships that began after the message. Receipts describe the conversation through the recorded position. They do not prove that every individual message was read. The current Web message presentation still needs the read-count display wired into the current design.

The Web `useRoomMessageReadCounts` hook batches and refreshes the viewer's own receipts while the page is visible. `RoomMessageReadCount` supplies an accessible label for integration into the current message design.

After a committed marker advance, the API emits a room-level `message-reads` invalidation over the existing event stream and Redis relay. It contains no reader identity or counts. The Web hook coalesces invalidations and fetches counts through the authorized endpoint, with a visible-page polling fallback for missed events and block changes. Reconnection also refreshes counts.

## Verification

API build, Web and desktop typechecks, and Drizzle consistency cover source compatibility. Migration application, multi-device ordering, Redis delivery, block changes and live receipt display remain unverified.
