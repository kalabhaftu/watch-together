# 0095 Create a room from a catalog title

## Decision

The discovery detail view links to room creation with the catalog title as an editable room name. The name is normalized and limited to the room-name constraints. The user supplies a playable video link through the existing creation flow. A catalog page is never passed to the playback queue.

## Verification

Web and desktop source uses the same title normalization. Verify navigation, long titles, sign-in redirects and creation with an actual playable source in the clients. Catalog metadata and provider availability remain subject to the existing discovery integration.
