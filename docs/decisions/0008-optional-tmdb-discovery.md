# ADR 0008: Optional TMDB metadata discovery

Date: 2026-12-01

Status: accepted in source; provider and browser behavior remain unverified.

## Context

The product brief calls for optional movie and TV discovery so people can find titles and save references for a watch party. Discovery metadata is not a playable media source. The app must continue to work when no metadata provider is configured.

## Decision

- Use TMDB's read-only v3 API from the authenticated NestJS API. Keep the API Read Access Token in the server-only `TMDB_API_READ_ACCESS_TOKEN` environment variable. An unset token returns an unavailable response and does not affect rooms, watchlists, or playback.
- Provide trending lists, bounded movie/TV search, and details with posters, backdrops, descriptions, genres, dates, ratings, cast, and official YouTube trailers. Use fixed upstream endpoints, bounded inputs and response bodies, request timeouts, adult-content filtering, per-user and per-process limits, and no-store responses.
- Do not persist TMDB metadata. Cache only TMDB's image configuration in process memory for six hours. Construct image URLs from the provider's configuration and validated image paths.
- Allow explicit saving of generated TMDB catalog URLs to personal or shared watchlists. Label those rows as metadata-only, allow opening the catalog page by explicit action, and keep them out of playback queues. The API rejects TMDB catalog domains as direct playback or queue sources, including when advancing a legacy queued item.
- Include an unmodified approved TMDB logo and the exact notice “This product uses the TMDB API but is not endorsed or certified by TMDB.” in Credits. Keep TMDB attribution secondary to Watch branding.
- Treat the developer API as noncommercial use. Obtain an appropriate TMDB license before commercial use, and review TMDB's current terms before release.

## Consequences

Discovery is optional and degrades without its token or when TMDB is unavailable. Rate limits are process-local, so multi-instance deployment needs shared limits. The current implementation has no configured token and has not been exercised against a live TMDB account or in a browser. The web interface uses the official-hosted stacked logo asset; its browser rendering remains unverified.

TMDB API data and images are attributed according to its current [FAQ](https://developer.themoviedb.org/docs/faq) and [logos and attribution guidance](https://www.themoviedb.org/about/logos-attribution). API access uses the documented [Bearer token](https://developer.themoviedb.org/docs/authentication-application); image URLs follow [TMDB's image construction rules](https://developer.themoviedb.org/docs/image-basics).
