# PostgreSQL backup and recovery

The scripts require Node.js and PostgreSQL command-line tools on PATH. Use a pg_dump version compatible with the server and matching pg_restore tools. Keep backups outside the repository in a restricted, encrypted location. On Windows, configure directory ACLs before writing a backup. Database dumps contain private account and conversation data.

## Create a backup

Provide `DATABASE_URL` through the protected environment of the operator process. The scripts accept PostgreSQL URLs with a host, user and database, plus optional sslmode, sslrootcert, sslcert, sslkey and connect_timeout parameters. Credentials are passed to the PostgreSQL tools through their environment. The scripts do not print connection URLs.

```powershell
node scripts/database-backup.mjs --output 'C:\Backups\watch-2026-12-28.dump'
```

The destination directory must already exist. The script writes a private temporary file, checks the archive table of contents, and publishes without overwriting an existing file. Record the printed SHA-256 digest in a separate protected record. A table-of-contents check does not establish that a restore will succeed.

## Restore into an isolated database

Create a new, empty database with a name such as `watch_restore_rehearsal` using your normal PostgreSQL administration procedure. Use a restricted role on an isolated server. Supply its connection URL through `RESTORE_DATABASE_URL`. If `DATABASE_URL` is set, the script rejects a destination with the same database name.

```powershell
node scripts/database-restore.mjs --archive 'C:\Backups\watch-2026-12-28.dump' --confirm-database watch_restore_rehearsal --sha256 '<recorded-sha256>'
```

The restore requires the exact destination name, an empty database and the recorded digest. It copies the archive to a private temporary directory, verifies the digest and restores in a single transaction without dropping existing objects. Allow temporary disk space for the copy. Only restore trusted archives. The script does not create, drop or replace databases.

After restoration, inspect migration history and representative records with the appropriate access controls. Record the restore duration and outcome. Dispose of the isolated database through your approved administrative procedure. Back up private media storage separately and verify its recovery and access controls. Define backup retention and deletion obligations before scheduling recurring backups.

These scripts have passed syntax checks. A real PostgreSQL backup and isolated restore have not yet been verified.
