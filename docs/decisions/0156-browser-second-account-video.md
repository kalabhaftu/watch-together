# Shared browser second-account video

## Decision

Keep the live two-account diagnostic in `deploy/shared-browser/controller-input-smoke.mjs`. It creates disposable guests and a private room on an explicitly configured staging origin. It checks decoded WebRTC video, viewer restrictions, controller assignment, navigation input and revocation. The assigned user reconnects to obtain the updated Neko profile. Cleanup checks room ownership and membership before stopping the session and deleting the disposable accounts.

The diagnostic can use a loopback HTTP proxy for both Node and Chromium. An optional frame capture is disabled by default because it may contain browser content. A captured frame must be removed after inspection.

## Verification

The staging run through an SSH tunnel received 14 decoded frames on a relay candidate. The viewer lacked navigation controls, assignment and reconnection succeeded, navigation input was acknowledged, and revocation hid the controls. Cleanup completed and no worker containers remained.

The captured frame showed a destination-unavailable page. Navigation acknowledgement and changed pixels do not prove the destination loaded. The cause remains unconfirmed. Audible output, effective filtering, ordinary client networking and automatic reconnection after a permission change remain unverified.

Five subsequent HTTPS requests through the egress container's loopback proxy returned HTTP 200 for the same destination. This checks the proxy's outbound path from its own container and does not establish the worker browser's behavior.

An automatic-reconnect diagnostic attempt stopped before the browser control became ready. It did not reach controller assignment and does not establish automatic recovery.

The private worker smoke also reached the public HTTPS destination through the egress proxy from inside a disposable worker. The worker stopped and its labeled Docker resources were removed. This confirms curl reachability through the worker network, with Chromium policy and page rendering still unverified.

## Latest isolated staging check

The worker ran under runsc with no published ports. Chromium selected a relay candidate and decoded 16 video frames. The probe received 159 audio bytes, which does not establish audible output. The worker stop returned 200 and its container, network and policy volume were removed. The subsequent policy inspection could not open an SSH channel, so effective filtering remains unverified. This probe used a private gateway tunnel and does not verify the ordinary Web UI or destination navigation.

## Web diagnostic follow-up

The ordinary Web diagnostic did not reach the Virtual browser controls. Chromium reported a room response of 200 while Next.js assets were still pending. The same assets returned 200 quickly through VPS loopback. An SSH-tunneled attempt also stalled. The cause of the client-side connection issue is unconfirmed.

The tunneled diagnostic removed the second member, then room deletion returned 404. The exact disposable room had no shared-browser or playback resources and only two recent guest accounts. Guarded cleanup removed that room and both guests. Verify the deployed API version and room deletion route before repeating this diagnostic.
