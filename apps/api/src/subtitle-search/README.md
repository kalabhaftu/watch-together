# OpenSubtitles search

Authenticated clients can request metadata from `GET /subtitle-search` with a
`query` of 2–120 characters, an optional lowercase `language` code such as
`en` or `pt-br` (default `en`), and an optional `page` from 1 to 5 (default 1).
The response contains `items`, `page`, and `totalPages`. The reported page
count is capped at five. The shared contract lives in
`packages/contracts/subtitle-search.ts`.

Set `OPENSUBTITLES_API_KEY` on the API process to an application key obtained
from OpenSubtitles. Keep it out of client builds and source control. Search
returns a 503 when the key is absent or the provider is unavailable. User and
provider request limits apply. With `REDIS_URL` configured, limits are shared
across API replicas and fail closed if Redis is unavailable.

This endpoint returns display metadata only. It does not download subtitles,
return provider URLs, or accept arbitrary network destinations. Download and
import require a separate bounded, explicit workflow.

The integration uses the documented [subtitle search endpoint](https://ai.opensubtitles.com/api-docs)
and [application headers](https://blog.opensubtitles.com/opensubtitles/how-to-build-a-movie-subtitle-finder-cli-with-python-and-the-opensubtitles-api).
