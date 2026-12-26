# 0094 Discovery genre browsing

## Decision

Web and desktop can browse popular movies or TV shows by an official TMDB genre. The API retrieves the genre list for the selected media type and uses the fixed TMDB discover endpoint with a bounded genre identifier and page. The existing discovery response contract, authentication, provider limits, timeouts and adult filtering apply. Movie and TV genre lists are fetched separately because their categories differ.

Results use the existing detail and watchlist actions. Catalog entries remain metadata references and cannot be played as media.

## Verification

API and client compilation checks cover source compatibility. A configured TMDB token and interactive Web and native desktop sessions are needed to verify provider responses, pagination, unavailable states and accessibility. See [TMDB movie discovery](https://developer.themoviedb.org/reference/discover-movie), [TV discovery](https://developer.themoviedb.org/reference/discover-tv), [movie genres](https://developer.themoviedb.org/reference/genre-movie-list) and [TV genres](https://developer.themoviedb.org/reference/genre-tv-list).
