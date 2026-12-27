# Web subtitle import screens

## Decision

Separate Web pages use the existing subtitle search and import transport for private library assets and room queue items. The user searches by title and language, pages through results, and explicitly saves a single-part subtitle. A save attempt clears the results because its download ticket may have been consumed.

The API authorizes the destination and enforces provider limits. Search results do not contain provider download URLs. The screens are available at `/media-library/{assetId}/subtitle-search` and `/rooms/{roomId}/queue/{itemId}/subtitle-search`. The subtitle managers link to these screens under [ADR 0188](0188-web-room-settings-navigation.md).

## Verification

Web typechecking passed. Provider access, quota exhaustion, destination authorization and browser rendering remain unverified. Multi-part imports remain unsupported.
