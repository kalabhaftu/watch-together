# 0088 Empty Web proxy requests

## Decision

Next can represent a bodyless POST or DELETE as a non-null stream. Proxies for shared-browser join and stop, screening cancellation, queue suggestions, direct messages, room actions, watch history and watchlists, notifications, blocks, media and profile photo deletion check for actual bytes when no body is accepted. They cancel the stream at the first byte and reject it. Routes that previously rejected a content type still do so.

## Verification

A staging Chromium session exposed the shared-browser join and stop failure. Direct API signaling smoke passed before this fix. The corrected shared-browser Web release is being checked on staging. The broader proxy changes require the next Web release and runtime verification.
