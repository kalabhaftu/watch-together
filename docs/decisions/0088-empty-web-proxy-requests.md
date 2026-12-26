# 0088 Empty Web proxy requests

## Decision

Next can represent a bodyless POST or DELETE as a non-null stream. Proxies for shared-browser join and stop, screening cancellation, queue suggestions and direct messages check for actual bytes when no body is accepted. They cancel the stream at the first byte and reject it. Routes that previously rejected a content type still do so.

## Verification

A staging Chromium session exposed the shared-browser join and stop failure. Direct API signaling smoke passed before this fix. The corrected Web release needs deployment and a repeat of the browser flow. Other proxies with similar checks remain candidates for review.
