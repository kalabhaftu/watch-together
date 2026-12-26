# 0102 YouTube playlist browsing

## Decision

Room owners can browse a YouTube playlist by link or ID in Web and desktop, select videos, and add up to 20 at once through the existing atomic queue import. Browsing uses the YouTube Data API playlist-items endpoint with a server-side `YOUTUBE_DATA_API_KEY`. The API checks room ownership before and after the provider request.

Each page contains up to 20 items. Requests have a five-second timeout, a 64 KiB response limit, and process-local limits of 30 requests per account per hour and 1,000 per day. Desktop limits a browse session to ten pages. The key supports public and unlisted playlists accessible to the API; private playlists requiring OAuth are outside this flow. Playback still follows the existing YouTube eligibility checks.

## Limits

The provider key must be configured and restricted on the API host. Live provider requests and interactive selection remain unverified. Limits reset on process restart and are not shared across API instances.

The provider request follows the [YouTube playlistItems.list reference](https://developers.google.com/youtube/data/reference/rest/v3/playlistItems/list).
