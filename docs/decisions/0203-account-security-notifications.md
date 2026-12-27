# Account security notifications

A successful password reset or confirmed email change creates a notification in the credential-change transaction. Each event type is grouped per account, with an unread count. The notification contains no password, email address, token or device information.

The account security preference defaults to enabled. Generic Web Push uses the existing outbox and rechecks the preference before delivery. Changing credentials revokes sessions as before. The user can see the notification after signing in again.

Clients opt in to the new notification kinds. The Web inbox and preferences support them. Export v9 includes the security preference and records. Earlier export versions retain their previous shapes. Migration 0093 adds the enum values and preference column and must precede the API release.

API and Web builds, typechecks and Drizzle consistency passed. Live credential-change notifications and push delivery remain unverified.
