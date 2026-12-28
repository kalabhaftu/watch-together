# 0279 Desktop download cancellation

## Decision

Give each private-media download a random identifier and bind cancellation to the asset and expected account. Keep cancellation state in the native process. The download checks the cancellation signal while reading, and an atomic state transition prevents cancellation after publication begins.

The existing partial-file guard removes unfinished files on cancellation or failure. Account changes and screen disposal request cancellation. Publishing still requires the size, checksum and current-account checks.

## Consequences

Cancellation can arrive too late once publication starts. Network requests made before streaming may need to finish before cancellation is observed. Native file cleanup and cancellation behavior require runtime verification.
