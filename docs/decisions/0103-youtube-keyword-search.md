# 0103 YouTube keyword search

## Decision

Room owners can explicitly search for videos in Web and desktop and select results for atomic queue import. The API checks ownership before and after the provider request. Queries are 2 to 100 characters and the response contains up to 15 videos. Search never starts playback.

The API uses the server-side `YOUTUBE_DATA_API_KEY` with a five-second timeout and 64 KiB response limit. Process-local limits allow five searches per account per day and 40 per process per day. The search requests embeddable videos with moderate safe search. Existing playback eligibility checks still apply.

## Limits

Live provider results and interactive selection remain unverified. The key must be configured and restricted on the API host. Limits reset on restart and are not shared between instances.

The request follows the [YouTube search.list reference](https://developers.google.com/youtube/data/reference/rest/v3/search/list).
