# Shared-browser capacity feedback

## Decision

The supervisor reports a distinct capacity response when its configured session limit is reached. Starting an existing session remains idempotent. The API accepts this response only for the authenticated start endpoint and validates the bounded response body. It still performs the normal compensating stop after a failed start.

The Web proxy exposes a fixed message for the recognized response. Other supervisor failures remain generic service-unavailable responses. Room membership and owner authorization are unchanged. There is no account allowlist.

## Verification

Supervisor and API builds and Web typechecking passed. Live capacity exhaustion, cleanup and browser rendering remain unverified. A worker-runtime capacity failure can still appear as a generic outage when it occurs outside the supervisor session limit.
