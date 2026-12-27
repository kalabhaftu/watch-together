# ADR 0127: Web Push device receipts

## Decision

Record each accepted push subscription ID on the account-level outbox job. A retry skips devices with a recorded receipt. Renew the claim before each send and fence receipt, completion and retry writes by the current attempt and active claim. Recheck the subscription and account before sending.

Migration 0081 adds an empty UUID array to existing outbox rows. It must be applied before starting the updated API.

## Limits

The push service and PostgreSQL cannot commit atomically. A crash after the provider accepts a push and before the receipt is saved can still cause a duplicate. A push already in flight cannot be recalled after an unsubscribe. Provider delivery and database recovery remain unverified.
