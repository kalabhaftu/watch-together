# PostgreSQL recovery tools

Add portable Node scripts around the PostgreSQL command-line tools. Backups use a private temporary file, archive listing, SHA-256 and no-overwrite publication. Restores require a matching digest and an explicitly confirmed, empty database with a recovery-only name. The restore runs in a single transaction.

The scripts do not manage database creation, retention, media backups or production cutover. Store archives securely and restrict access. Syntax checks passed; a real backup and restore remain unverified. See [recovery instructions](../DATABASE_RECOVERY.md).
