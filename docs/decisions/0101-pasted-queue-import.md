# 0101 Pasted queue import

## Decision

Room owners can paste up to 20 external video URLs, one per line, and review them before adding them to the queue. Web and desktop use the shared request validator. The API checks ownership, the expected queue revision, available capacity, URL and title rules, and inserts the batch in one transaction. It increments the queue revision and publishes the new queue once.

`POST /rooms/:id/queue/import` accepts `expectedRevision` and `items`, with `sourceUrl` and an optional `title` per item. It returns the room queue. Private media must use the existing authorized sharing flow. Catalog pages cannot be played. YouTube links without a title use the video ID as a label without fetching provider metadata.

Clients refresh after conflicts or uncertain outcomes and ask the owner to review the queue before retrying. The import never fetches a remote list and does not start playback.

## Limits

Web and desktop source and builds cover the import. Live authorization, concurrent changes, network failure and interactive preview behavior remain unverified.
