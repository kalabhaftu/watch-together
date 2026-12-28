# Operational outbox retention

Email and Web Push outbox cleanup use separate API settings, `AUTH_EMAIL_OUTBOX_RETENTION_DAYS` and `PUSH_OUTBOX_RETENTION_DAYS`. Each defaults to 30 days and accepts integers from 1 to 365. Invalid values stop API initialization.

Age is measured from record creation. Only delivered or failed rows are eligible. Pending jobs, accounts, messages, media and in-app notifications are excluded. Cleanup processes at most 500 rows per pass and drains backlogs on later polls. Cleanup errors are logged without stopping delivery. Email cleanup runs even when email delivery is unconfigured.

API typecheck and build passed. Database cleanup and backlog behavior remain unverified at runtime. These settings cover operational outboxes and do not configure retention for user content.
