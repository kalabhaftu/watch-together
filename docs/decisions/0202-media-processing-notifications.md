# Media processing notifications

The processing worker inserts an owner-scoped notification in the transaction that marks a job ready. The owner preference defaults to enabled. A generic push outbox entry is created when a subscription exists, and delivery rechecks the preference and unread state. No filename or media content is included in the push payload.

The API exposes the new kind only to clients that opt in. It checks asset ownership when returning or marking notifications. Deleting an asset removes its completion notification under the same owner lock used by the worker. Web links to the private playback page. Existing account export versions retain their original shapes, while v8 includes the new preference and records.

Migration 0092 adds the enum value and preference column. Apply it before deploying the API and worker. API, worker and Web builds, TypeScript checks and Drizzle consistency passed. Actual transcoding, notification delivery and migration on staging remain unverified. Media processing stays disabled there until the isolated processor can be built and verified.
