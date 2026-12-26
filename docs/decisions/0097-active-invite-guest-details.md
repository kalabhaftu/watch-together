# 0097 Active invitation guest details

## Decision

Room owners can see whether an active invitation permits account-free guest viewing. The API exposes `GET /rooms/:id/invites/details` with the same owner authorization, active-link filtering and 50-link bound as the existing list. Each item includes `allowGuests`. The original list response remains unchanged for older clients.

Web and desktop validate the detailed response using the shared contract. When an older API returns 404 for the details route, clients use the original list and show the guest setting as unknown. No invitation token is returned by either list.

## Limits

API and Web typechecks, desktop production build and offline locked Cargo check cover compilation. Verify owner authorization, revoked and expired links, legacy fallback and native display in the target runtime.
