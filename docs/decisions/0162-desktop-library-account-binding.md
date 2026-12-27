# Desktop media account binding

## Decision

Desktop library, upload, download, room share and subtitle commands carry the account identifier expected by the calling screen. Native commands verify the current session and API configuration around requests. Long-running uploads check the account between parts. Account changes remount the room catalog and invalidate stale results.

The API remains responsible for authorizing every operation. A request already sent can complete after a local account change, so callers discard stale responses and refresh the active account. An API configuration identity guard prevents a command from continuing with a replaced connection.

## Verification

Desktop TypeScript and offline Cargo checks passed. Live account switching during requests and transfers remains unverified.
