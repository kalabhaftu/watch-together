# Private media recovery

PostgreSQL references files in the private media root, including uploads, renditions, photos and attachments. Back up the full root and database in the same write-free maintenance window.

The media backup creates a new directory and records file sizes and SHA-256 digests in a manifest. Restore requires the separately recorded manifest digest and a new explicitly confirmed isolated directory outside the live root. The tools reject links and special files, verify copied content, and leave incomplete destinations for operator inspection.

See [the recovery runbook](../DATABASE_RECOVERY.md) for commands, limits, permissions and retention. Syntax checks do not establish a successful recovery. A real paired restore and access verification remain outstanding.
