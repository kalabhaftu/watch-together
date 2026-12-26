# 0084 Create a room with a screening

## Decision

The Web room-creation form can schedule a screening for the new room. The screenings page links to this flow with scheduling enabled. The form accepts a local start time, rejects invalid or nonexistent local times, and sends a UTC timestamp through the existing screening contract. An optional video is added to the room queue without starting playback.

Room creation and scheduling use the existing separate API operations. If scheduling fails after creation, the form retains the room ID and offers a retry or a link to the room. An uncertain scheduling response requires checking the room schedule before retrying. An uncertain room-creation response directs the user to their rooms to avoid an automatic duplicate.

## Verification

The flow needs interactive verification of local time zones, daylight-saving transitions, network failures and duplicate prevention. Desktop creation and scheduling remain separate work.
