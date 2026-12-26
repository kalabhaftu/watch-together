# 0104 Local subtitle URLs

## Decision

Web and desktop can load an explicitly selected HTTPS .srt or .vtt URL into the existing local subtitle track. The client fetches directly from the user's device without credentials or referrers and rejects redirects. The request has a 15-second timeout and a 5 MB streamed size limit. Changing media or selecting another track cancels the pending request.

The subtitle server receives the device's request and must allow cross-origin access. The file remains local and is not shared with room members. Existing subtitle conversion and display settings apply.

## Limits

TypeScript checks passed for Web and desktop. Live cross-origin access and subtitle rendering remain unverified. Hostname validation cannot establish where a domain resolves, and browser network restrictions still apply.
