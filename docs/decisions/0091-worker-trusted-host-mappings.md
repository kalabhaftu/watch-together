# 0091 Trusted worker host mappings

## Decision

The isolated runsc worker could reach the trusted TURN endpoint by its session-network IP, but could not resolve the Docker network alias. Independent Chromium probes established public TURN relay connectivity over UDP and TCP. The worker now receives fixed TURN and egress host mappings to their verified session-network endpoints.

The supervisor verifies the trusted container identities and network membership, checks that each distinct address is private and belongs to the network's configured subnet, and permits only the two fixed aliases. Worker validation compares the exact mappings with the current endpoints. Unexpected mappings or endpoint drift fail closed. No additional DNS servers, network attachments, ports or capabilities are granted. Reconciliation revokes the session token before attempting worker cleanup when runtime validation fails or throws. A failed cleanup remains in the stopping state for retry.

## Verification

Supervisor typecheck and build passed. Deploy the supervisor and repeat the full Chromium media, filtering, isolation, revocation and cleanup gates with general access disabled until verification succeeds.
