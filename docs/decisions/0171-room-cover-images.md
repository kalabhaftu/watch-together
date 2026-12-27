# Room cover images

## Decision

Room owners can upload or remove a static cover image. Current room members can view it. The API checks membership and ownership on every request, bounds uploads to 512 KiB and 1024 pixels per dimension, and includes cover bytes in the private media quota. Migration 0088 stores one cover per room and removes it when the room is deleted.

The Web settings page at `/rooms/{id}/cover` accepts JPEG, PNG and WebP files and prepares a bounded PNG locally. The API validates PNG structure and bounded decompression. Image responses are private and are not cached. The existing room workspace does not yet link to this page or display the cover.

## Verification

API build, Web typecheck and Drizzle consistency checks are the source checks for this change. Migration application, browser image preparation, authorization and quota behavior still need live verification. Native controls remain a later platform task.
