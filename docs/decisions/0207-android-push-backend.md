# Optional Android push backend

The API exposes authenticated FCM device registration and removal. Tokens are encrypted with AES-256-GCM and indexed by their SHA-256 hash. A token can belong to one account at a time. Account deletion removes devices and their queued deliveries.

Migration 0094 adds device and outbox tables and a trigger for new unread notifications. The trigger covers writes from the media worker as well as the API. Delivery rechecks the device owner, account, notification visibility and preference. Requests contain only a generic data message. Retries are bounded to eight attempts and one hour. Unregistered tokens are removed only if ownership and ciphertext still match.

The optional API configuration requires a protected service-account file and a separate encryption key. Invalid or missing configuration leaves other features available. See [API setup](../API_SETUP.md) and [Firebase HTTP v1](https://firebase.google.com/docs/cloud-messaging/send/v1-api).

The API build, typecheck and Drizzle consistency passed. Live PostgreSQL trigger behavior, Firebase delivery and native registration remain unverified. The push retention setting also applies to terminal FCM outbox records.
