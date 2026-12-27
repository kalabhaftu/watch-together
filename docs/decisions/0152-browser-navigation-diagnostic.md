# Browser navigation diagnostic

## Decision

The optional Web UI diagnostic can send a navigation command and optionally capture a frame for manual inspection. Frame capture is disabled by default and may contain browser content.

## Verification

Staging Web UI start, join and stop passed. The selected UDP relay decoded video at 1280 pixels wide. A manually inspected frame showed the example.org page after navigation on the second attempt. The first attempt displayed a destination-unavailable page. The cause of the intermittent failure remains unconfirmed. Audio, filtering and live second-account input remain unverified.
