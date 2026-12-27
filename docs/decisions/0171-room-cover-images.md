# Room cover images

## Decision

Room owners can upload or remove a static cover image. Current room members can view it. The API checks membership and ownership on every request, bounds uploads to 512 KiB and 1024 pixels per dimension, and includes cover bytes in the private media quota. Migration 0088 stores one cover per room and removes it when the room is deleted.

The Web settings page at `/rooms/{id}/cover` accepts JPEG, PNG and WebP files and prepares a bounded PNG locally. The API validates PNG structure and bounded decompression. Image responses are private and are not cached. Room settings links to the page and displays the cover under [ADR 0188](0188-web-room-settings-navigation.md).

Room summaries include a nullable `coverRevision` for rendering the private image through `/api/rooms/{id}/cover?v={revision}`. A reusable Web `RoomCoverImage` component is available for the workspace. Cover changes are recorded as room-detail updates in the activity history. The revision derives from the room activity sequence and survives cover removal.

Invited guests can read covers through `/api/room-guest/{id}/cover` while their invitation and guest session remain valid. Guest room responses include the revision. The same guest-access predicate checks expiry, revocation, guest permission and friends-only policy for both room and cover reads. The reusable image component supports the guest endpoint with `audience="guest"`.

## Verification

API build, Web typecheck and Drizzle consistency checks are the source checks for this change. Migration application, browser image preparation, authorization and quota behavior still need live verification. Android room tools now provide private cover viewing and owner upload and removal. The client prepares a bounded static PNG using AndroidX EXIF orientation handling.
