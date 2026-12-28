# 0280 Direct-message retention

## Decision

Support deployment-configured expiry of direct-message content through `DIRECT_MESSAGE_RETENTION_DAYS`. An empty value disables expiry. Valid values range from 1 to 3650 days and apply to messages from both participants based on creation time.

Process at most 100 messages per sweep. Lock the conversation, recheck eligibility, and preserve message IDs and sequence positions as tombstones. Remove pins and reactions, queue attachment cleanup, and publish content-free change events after commit. Add a partial index for the expiry scan.

## Consequences

Expiry is irreversible once content and attachments are removed. Operators must choose the retention period explicitly. Migration 0103 adds the index and must be applied before enabling expiry. Database concurrency, cleanup and cross-client refresh remain unverified at runtime.
