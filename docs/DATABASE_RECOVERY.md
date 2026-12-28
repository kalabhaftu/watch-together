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

After restoration, inspect migration history and representative records with the appropriate access controls. Record the restore duration and outcome. Dispose of the isolated database through your approved administrative procedure. Back up private media storage as described below and verify its recovery and access controls. Define backup retention and deletion obligations before scheduling recurring backups.

These scripts have passed syntax checks. A real PostgreSQL backup and isolated restore have not yet been verified.


## Paired database and media backup

The database contains references to files under `MEDIA_STORAGE_PATH`. This root also contains private profile photos and message attachments. Use the same maintenance window for the database and media backups. Drain processing and pause all writers, including API instances, media workers and processors, through your approved operations procedure. Keep writes paused until both backups finish. The file scanner detects changes during copying, but it cannot establish consistency with PostgreSQL by itself.

Use a pre-existing restricted, encrypted backup parent outside the live media tree and repository. On Windows, configure its ACLs first. Supply `DATABASE_URL` through the protected operator environment. Set `MEDIA_STORAGE_PATH` to the absolute live storage path. Example paths below are placeholders.

```powershell
$env:MEDIA_STORAGE_PATH = 'C:\WatchData\media'
node scripts/database-backup.mjs --output 'C:\Backups\watch-20261228.dump'
node scripts/media-backup.mjs --output 'C:\Backups\watch-20261228-media'
```

Record both printed SHA-256 digests together in a separate protected record. The media destination must be new. It contains `manifest.json` and a `files` tree, including hidden and empty directories. A failed operation may leave an incomplete destination without a valid completion manifest. Do not treat it as a backup. Inspect it under your approved cleanup procedure.

## Restore media into an isolated directory

Restore the matching database dump into a new isolated database using the procedure above. Keep the restored application and workers stopped while checking the data. Set `MEDIA_STORAGE_PATH` to the absolute live storage path for the overlap guard, even when operating on a separate recovery host. Choose a new directory whose basename starts with `watch_restore_`. Its parent must already exist and be private.

```powershell
node scripts/media-restore.mjs --backup 'C:\Backups\watch-20261228-media' --destination 'C:\Recovery\watch_restore_rehearsal' --confirm-directory 'C:\Recovery\watch_restore_rehearsal' --sha256 '<recorded-media-manifest-sha256>'
```

The restore checks the manifest digest and every file before creating the destination, then verifies each file again while copying. It never overwrites an existing destination or switches the live application. An interrupted copy may leave `.watch-restore-incomplete` in the new directory. Investigate and use a new destination for another attempt. The tools reject links and special files and cap the manifest at 64 MiB, with up to 200,000 files and directories each.

Before any authorized cutover, compare restored database references with the restored files, check ownership and permissions, and verify representative private playback, attachments and profile photos in an isolated environment. Keep external delivery and background processing disabled during rehearsal. Record the outcome and duration. Define encrypted off-host retention and deletion procedures for both backups. Syntax checks do not establish successful recovery.
