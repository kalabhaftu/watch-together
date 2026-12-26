# ADR 0037: Generic Web Push delivery

Date: 2026-12-03
Status: accepted; source implemented, migration and browser delivery remain unverified.

## Context

The notification feed already persists friend requests, direct messages, room mentions, and targeted room invitations. Users need an optional browser alert when the app is not open, without exposing names, message text, or room details in operating-system notifications. The product makes paid features available without subscription gating, so push delivery does not use Firebase paid products or a billing integration.

## Decision

- Use the browser Push API and VAPID with the `web-push` server package. Leave delivery disabled until a complete, externally valid VAPID subject and matching public/private key pair are configured. Keep the private key on the API server.
- Require an authenticated user and same-origin write for subscription changes. Store subscriptions by account and a hash of the push endpoint. A globally unique endpoint may move between accounts only after the signed-in user selects Enable; viewing notification settings never transfers it.
- Validate HTTPS endpoints against known browser push-service hostnames and reject credentials and non-default ports. Recheck the current unread notification kind and its preference immediately before delivery.
- Queue generic push work in the same database transaction as notification creation. Coalesce by account, notification kind, and minute. Send only a generic payload, retry transient failures with bounds, remove expired or permanently rejected endpoints, and retain terminal outbox state for 30 days.
- Keep the existing service worker as a thin loader for separate offline-shell and push-notification modules. Clicking an alert opens the same-origin notification feed.
- Require migration 0030 and a continuously running API worker process for delivery. Request-only serverless execution does not guarantee that the process-local outbox poller will run continuously.

## Consequences and limits

Web Push adds no Firebase credential, subscription plan, user-content payload, or media permission. API and Web typechecks and production builds passed; Drizzle consistency passed and migrations 0000–0051 are applied to the isolated verification database as of 2026-12-20. VAPID configuration, notification-specific database behavior, browser permission flows, provider delivery, account transfer, and operating-system display have not been runtime-verified. Native desktop/Android notification delivery remains future work.
