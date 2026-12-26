# 0081 Room playback permissions

## Decision

Room owners may enable playback controls for current members. The setting defaults to disabled. When enabled, members may play, pause, seek, change speed and toggle repeat for the current source. Loading or replacing a source, selecting the next queue item, managing the queue and publishing a stream remain owner-only.

The API checks current membership and the room setting inside the same room-locked transaction as the playback revision check. The owner alone can update the setting. The shared TypeScript contract validates the permission response and update request.

The Web settings panel updates the owner’s controls immediately. Other visible clients refresh permissions every ten seconds and on focus. A denied command also refreshes permissions. The API enforces changes immediately even when a client has not refreshed yet.

## Deployment and verification

Apply migration 0061 before starting the updated API. Desktop and Android do not yet expose the setting or member controls. Database authorization, concurrent updates and interactive playback remain runtime-unverified.
