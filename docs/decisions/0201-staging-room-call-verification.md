# Staging room call verification

The configured LiveKit Cloud endpoint and room-list API were reachable from the VPS. The Web room call was exercised on the deployed staging release using two disposable guest accounts in separate Chromium profiles. The browser profiles used synthetic capture devices and a generated audio signal with explicit per-origin media permissions.

The owner started the call and the member joined automatically in listen-only mode. After the member explicitly unmuted, both clients received audio RTP with nonzero audio energy and had playing remote audio elements. The owner started the camera, the member decoded video and displayed it in Call media, and stopping the camera removed the member's tile. The call-state endpoint reported both accounts. The member disconnected after the owner left.

The disposable room and accounts were removed. A subsequent database check found no matching room, and the LiveKit room-list API reported no active rooms. This verifies the Web room call path with synthetic devices. Physical microphone and speaker behavior, screen sharing, direct calls, native clients and degraded networks remain unverified.
