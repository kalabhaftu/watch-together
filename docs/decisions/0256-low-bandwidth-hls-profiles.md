# Low-bandwidth HLS profiles

Add 144p and 360p to the shared first-party rendition list. The processor targets 140 and 500 kbps video respectively. Muxed audio targets are 48 and 80 kbps. Separate audio playlists retain their existing encoding settings.

Clients accept both paths and use 144p for extreme automatic HLS selection where available. Existing HLS assets fall back to their lowest available level. External DASH retains the previous 240p floor because its manifests may lack 144p.

Migration 0099 expands database profile constraints. New renditions increase processing and storage requirements. Existing assets gain them only after reprocessing. Live transcode and playback behavior remains unverified.
