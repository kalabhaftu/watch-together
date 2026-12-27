# Subtitle search

## Decision

Authenticated clients can search OpenSubtitles metadata through `GET /subtitle-search`. The Web proxy exposes the same operation at `/api/subtitle-search`. The shared contract bounds query length, language, page and returned metadata. The API holds the optional provider key, uses a fixed destination, bounds response size and time, and applies per-account and provider rate limits.

Search requires `OPENSUBTITLES_API_KEY`. A dedicated `SUBTITLE_SEARCH_SIGNING_KEY` enables short-lived account-bound download tickets for single-part results. The explicit download endpoint validates and consumes the ticket, restricts the provider URL, rejects redirects, and returns validated plain-text WebVTT. Provider URLs never reach clients. The Web proxy enforces same-origin writes.

Application budgets limit download attempts to three per account per hour and twenty globally per day. Provider quota can be lower and is charged when the provider issues the link. Redis is required for shared limits and single-use tickets across API replicas. Failed attempts can consume a ticket and require a new search. The API also accepts the selected ticket at the private-media and room-queue subtitle import routes. It checks destination ownership and known limits before spending provider quota, then rechecks permissions and limits in the existing creation transaction. A destination change or storage limit can still prevent saving after a download. The Web transport provides validated search and import functions for the current interface. Multi-part downloads and Web UI integration remain open.

## Verification

API build and API and Web TypeScript checks passed. Live provider access, quotas, downloads, database imports and the UI flow remain unverified. See the [module documentation](../../apps/api/src/subtitle-search/README.md) for provider references and configuration.
