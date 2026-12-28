# 0281 Desktop private-media cache

## Decision

Offer an account-scoped, device-local cache for explicit downloads. The preference defaults off and is stored locally per account. Cached files are unencrypted, which is disclosed in the control. Store at most 512 MiB total and 256 MiB per entry, evicting older entries as needed.

Verify size and SHA-256 on reads and writes. Recheck the current account and library access before publishing a cached copy to Downloads. Clearing an account or asset cache fences in-flight writes. Account and library deletion request the corresponding cache cleanup.

## Consequences

Cached copies require a connection to recheck access. Downloads remain in the user's Downloads folder when the cache is cleared. File permissions and cleanup behavior require native runtime verification.
