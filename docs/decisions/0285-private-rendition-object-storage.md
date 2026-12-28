# 0285 Private rendition object storage

## Decision

Extend the S3-compatible driver to publish validated HLS files and thumbnails under immutable, attempt-scoped keys. The worker records the winning attempt in `media_asset_metadata` only after publication and the existing ownership checks. Migration 0104 adds the nullable attempt ID. Existing local renditions remain readable.

The API authorizes each request before reading a committed attempt. It bounds playlist and thumbnail reads and checks advertised object sizes. The worker serializes local promotion for an asset across finalizers. A periodic reconciler removes old uncommitted attempts after checking database ownership under the owner lock. Asset and account cleanup remove recognized derived objects before local originals.

## Consequences

Upload parts, processing inputs, and temporary promoted files still need private shared disk. Keep the S3 driver and credentials available while any committed remote objects exist. The API and worker need the appropriate private bucket permissions, including prefix listing and deletion. Apply migration 0104 before running the updated API or worker. Provider interoperability and crash recovery remain unverified at runtime.

New remote originals record their backend in the existing storage key. Deletion refuses to discard their metadata when object storage is disabled. Originals published by the earlier implementation have no backend marker, so retain the driver until those records have been migrated or removed with the driver enabled.
