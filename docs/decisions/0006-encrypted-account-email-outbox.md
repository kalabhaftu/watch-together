# ADR 0006: Encrypted account email outbox

Date: 2026-12-01
Status: accepted; migration and runtime behavior remain unverified.

## Context

Registration verification, verification resend, and password reset must return generic responses without waiting on an external email provider. Challenge tokens need to be recoverable by a worker to construct links, while only their hashes should be used for challenge lookup.

## Decision

- Persist each challenge and its email-delivery job in the same PostgreSQL transaction.
- Store only the user and purpose plus an AES-256-GCM encrypted challenge token, nonce, and authentication tag. Resolve the recipient from the user row when sending; do not copy email addresses or message content into the queue.
- Use the database as the queue with row locks and `SKIP LOCKED`, a bounded claim lease, at most eight delivery attempts, capped backoff, and terminal-row retention. No queue package is needed for the single-instance foundation.
- Keep manual verification/reset links behind the explicit development setting. They bypass the outbox and must not be enabled in production.
- Require a stable 32-byte base64url encryption key for Resend delivery. Share it among API instances, keep it in a secret manager, and drain pending jobs before rotating it.
- Use generic public response bodies and a 250 ms minimum response duration. Treat this as a timing-risk reduction only; compare known and unknown account timing distributions before claiming the paths are indistinguishable.

## Consequences

The database contains recoverable, authenticated ciphertext and depends on the out-of-band key for delivery. A lost or rotated key makes pending jobs undecryptable. Delivery is at least once: a process failure after provider acceptance but before recording success can send a duplicate link. Tokens remain single-use and superseded challenges are discarded before delivery. Migration application, Resend delivery, retry recovery, key rotation, and timing distributions still require runtime verification.
