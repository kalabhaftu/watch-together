# Subtitle search

## Decision

Authenticated clients can search OpenSubtitles metadata through `GET /subtitle-search`. The Web proxy exposes the same operation at `/api/subtitle-search`. The shared contract bounds query length, language, page and returned metadata. The API holds the optional provider key, uses a fixed destination, bounds response size and time, and applies per-account and provider rate limits.

Search is available only when `OPENSUBTITLES_API_KEY` is configured. The endpoint returns no download links and accepts no remote URLs. Downloading and importing subtitles still needs an explicit, authorized workflow. Web UI integration remains open while the Web redesign is underway.

## Verification

API and Web TypeScript checks passed. Live provider access, quotas and the UI flow remain unverified. See the [module documentation](../../apps/api/src/subtitle-search/README.md) for provider references and configuration.
