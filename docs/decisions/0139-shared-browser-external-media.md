# Shared-browser external media verification

## Decision

Keep relay-only WebRTC and authenticated room membership for the staging browser. The public IP provides no access control. The owner manages the session and controller permissions, and the staging host permits one worker.

Provide a bounded external diagnostic using the installed Neko SDK and the Web adapter. It creates a disposable guest, room and session, reports candidate types and decoded video frames, and cleans up through the API. It checks sole ownership and membership before deleting the room or clearing a guest on older staging APIs. It never prints credentials or candidate addresses.

Detect missing WebRTC support before mounting the client and provide a useful recovery message when the video connection fails.

## Verification and limits

The VPS Web release was built and activated with its prior release retained. Public signaling returned 101 and session cleanup passed. An isolated Brave/Chromium probe using the Web adapter received a UDP relay and decoded 1280-pixel-wide video after activation. The probe uses a locally served diagnostic page at the staging origin, so it does not verify the full Web UI.

The in-app browser showed a media failure before deployment. Its cause remains unconfirmed. Audible output, effective filtering and external multi-user controls remain unverified.
