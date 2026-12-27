# Shared-browser capacity feedback

## Decision

The supervisor reports a distinct capacity response when its configured session limit is reached. Starting an existing session remains idempotent. The API accepts this response only for the authenticated start endpoint and validates the bounded response body. It still performs the normal compensating stop after a failed start.

The supervisor also reports capacity when the Docker worker count reaches the configured maximum. It does so only after cleanup of the attempted session succeeds. Failure to count workers or clean up remains a service-unavailable response.

The Web proxy exposes a fixed message for the recognized response. Other supervisor failures remain generic service-unavailable responses. Room membership and owner authorization are unchanged. There is no account allowlist.

## Verification

Source checks cover the supervisor, API and Web. Live capacity exhaustion, cleanup, retry and browser rendering remain unverified.
