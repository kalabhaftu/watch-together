# 0282 Private attachment object storage

## Decision

Keep local storage as the default for private message attachments. Allow an API-only S3-compatible bucket for newly published attachments using `OBJECT_STORAGE_DRIVER=s3`. Configure `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` and optionally `S3_ENDPOINT` and `S3_SESSION_TOKEN`. Endpoints must use HTTPS except for loopback development. Use a private bucket with conditional PUT support, and grant only the required object read, write, delete and prefix-list permissions.

Uploads still stage on the API's private filesystem. The API verifies size and computes SHA-256 before publishing with a conditional write. Existing local attachments remain readable while S3 is enabled. Cleanup checks both locations and retains database records when remote deletion fails. No public object URLs or credentials are returned to clients.

## Consequences

The local staging directory still needs persistent storage. Keep the original local files until an explicit migration is completed. Switching back to local storage makes S3-only attachments unavailable until S3 is re-enabled. ADR 0284 extends the driver to private library originals. Renditions remain filesystem-backed. Bucket versioning and lifecycle rules must account for retained object versions. S3 interoperability and recovery have not been verified against a live provider.
