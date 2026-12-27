# Stable room media source selection

The API now selects a private video's HLS master when the queue item is loaded, if a ready rendition exists. It persists that URL in the playback row. If processing is not ready, the original-file URL stays active for that playback session. Selecting the item again can pick up a newly ready rendition.

Previously, reading playback could substitute an HLS URL as processing changed while leaving the revision unchanged. Clients could interpret this as a new source and lose local loading consent. Queue previews may still reflect current processing readiness independently of active playback.

Existing playback rows retain their stored URL. On rollout, a row previously served through the dynamic HLS substitution may return to its stored original-file URL until selected again. No migration is required. API TypeScript checking passed. Live processing and multi-client playback transitions remain unverified.
