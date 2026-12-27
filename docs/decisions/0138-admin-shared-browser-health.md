# Administration shared-browser health

## Decision

The restricted Web service-health view reports the shared-browser supervisor's runtime preflight. The API calls an authenticated, API-certificate-only supervisor endpoint. The supervisor checks Docker, CPU capacity, the pinned image and trusted service health. Concurrent checks share a result cached for ten seconds.

Disabled configuration is reported separately from an unavailable supervisor. The result does not establish end-to-end media, filtering, or session cleanup behavior. Older API responses omit this field and the Web view displays “Not reported.”

## Verification

Supervisor and API typechecks and builds passed. Web typecheck passed. The endpoint requires the matching supervisor and API release. Live mTLS, Docker preflight and Web rendering remain unverified for this revision.
