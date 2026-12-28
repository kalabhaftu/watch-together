# Linux supervisor state lock recovery

On Linux the supervisor retains a kernel advisory lock on a persistent state lock file. The lock is released when the process exits, including after a crash. The helper uses /usr/bin/flock from util-linux and requires a local filesystem that supports flock. The lock file must remain in place while the service is running.

The marker prevents older supervisors that create an exclusive lock file from starting concurrently. Existing PID, empty or unknown lock files fail closed. For the one-time migration, stop the old supervisor, confirm no supervisor process is using the state directory, and remove only the confirmed legacy lock file before starting the new release. Never remove the new marker while any supervisor is running. An interruption before the first marker is written also requires this recovery procedure.

Non-Linux systems retain the exclusive-file lock and its manual crash recovery. The supervisor typecheck and build passed. Linux flock behavior and migration on the VPS remain unverified.
