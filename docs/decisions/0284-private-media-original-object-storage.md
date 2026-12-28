# 0284 Private media original object storage

## Decision

Extend the optional S3-compatible storage setting from ADR 0282 to new private media originals. Multipart upload staging stays local. After assembly and checksum calculation, publish the original to the private bucket. Retain legacy local reads and serve authorized byte ranges through the API.

The media worker can stage an original from the bucket after checking its size and SHA-256 against the database. It needs the same API-only storage configuration and read permission. Account and asset deletion remove remote originals as well as local files. Owner reconciliation includes remote originals.

## Consequences

Processing inputs and upload parts still require the private shared filesystem. ADR 0285 extends the driver to HLS renditions and thumbnails. Existing local originals remain on disk and must stay available until migrated. Configure the bucket and staging capacity before enabling the driver. Provider interoperability, failure recovery and streaming remain unverified at runtime.
