# OpenSubtitles search

Authenticated clients can request metadata from `GET /subtitle-search` with a
`query` of 2–120 characters, an optional lowercase `language` code such as
`en` or `pt-br` (default `en`), and an optional `page` from 1 to 5 (default 1).
The response contains `items`, `page`, and `totalPages`. Each item includes up
to eight file identifiers, names and part numbers. A single-part result can
include a `downloadToken`. The reported page count is capped at five. The
shared contract lives in `packages/contracts/subtitle-search.ts`.

Set `OPENSUBTITLES_API_KEY` on the API process to an application key obtained
from OpenSubtitles. Keep it out of client builds and source control. Search
returns a 503 when the key is absent or the provider is unavailable. User and
provider request limits apply. With `REDIS_URL` configured, limits are shared
across API replicas and fail closed if Redis is unavailable.

For explicit download, configure a dedicated `SUBTITLE_SEARCH_SIGNING_KEY`
containing 32 random bytes encoded as unpadded base64url. Without it, search
continues and tokens are null. Keep the key stable and server-side. Generate
one with `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"`.

Send `POST /subtitle-search/download` with JSON `{ "fileId": 123, "token": "…" }`
from the chosen search result. Tokens expire after ten minutes and bind the
account, file and language. Multi-part results have no token and cannot be
downloaded. Tokens are consumed once using the shared limiter. If a request
fails after consumption, search again before retrying. The response contains
`fileId`, `fileName`, `language`, and validated plain-text WebVTT `content`
for an explicit later import. No data is written to the database.

To import directly, POST the same selection to
`/media-library/:assetId/subtitles/import` or
`/room-queue-subtitles/:roomId/:itemId/import`. The API checks the private
asset or room ownership and known subtitle limits before requesting a download.
The existing subtitle creation transaction rechecks authorization, limits and
duplicates before saving. These routes return the usual `{ item }` response.
Changes to the destination during the provider request can still prevent saving
after the provider has counted the download.

The application permits three download attempts per account per fixed hour
and twenty globally per fixed 24-hour window. These are application budgets,
independent of the provider's anonymous allowance. OpenSubtitles counts the
download when its API issues the temporary link, even if fetching or validating
the file subsequently fails. There are no automatic retries. The service
accepts only HTTPS links under `www.opensubtitles.com/download/`, rejects
redirects and fetches without provider credentials. It accepts at most 512 KiB
of UTF-8 SRT or VTT and rejects unsupported formatting. Provider links are never
returned. Redis is required for shared limits and single-use tokens across
multiple API replicas.

The integration uses the documented [subtitle search endpoint](https://ai.opensubtitles.com/api-docs)
and [application headers](https://blog.opensubtitles.com/opensubtitles/how-to-build-a-movie-subtitle-finder-cli-with-python-and-the-opensubtitles-api).
