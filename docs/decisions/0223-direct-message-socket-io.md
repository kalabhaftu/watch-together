# 0223 Socket.IO direct-message updates

Web direct-message conversations, the inbox and incoming-call notifications now prefer the authenticated Socket.IO transport. The API uses the existing direct-message event hub and validates conversation access before and after subscribing. Sessions and conversation access are rechecked every 30 seconds. Account subscriptions receive only that account's supported wake-ups.

The Web transport shares connection, timeout and authorized SSE fallback handling with room updates. It validates event envelopes through the shared contracts. Desktop and Android still use SSE. The Nginx route and configuration requirements are described in [ADR 0222](0222-room-socket-io.md).

API and Web typechecks and builds passed. Live upgrades, authorization changes and fallback remain unverified.
