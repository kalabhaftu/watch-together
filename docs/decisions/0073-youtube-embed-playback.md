# ADR 0073: Official YouTube embed playback

Date: 2026-12-17
Status: accepted; Web/API source implemented; provider and browser runtime verification pending.

## Context

The playback queue accepts HTTPS media links, but YouTube watch pages are not direct media files and must not be fetched as if they were. The project must not extract streams, bypass DRM, or remove provider controls and attribution. Google API policies also require Made for Kids checks before embedding and accurate disclosures about provider data use.

## Decision

- Recognize only HTTPS YouTube watch, short, live, embed, and `youtu.be` URL forms with a valid 11-character video ID. Do not proxy the page or extract media.
- Load the official IFrame Player API only after a user explicitly requests the embedded player. Use `youtube-nocookie.com`, preserve the page Referer, retain the provider player controls/branding, and do not start the iframe with autoplay enabled.
- Before the iframe loads, authenticate the request, verify current room membership and that the requested video is the room's active source, then call the YouTube Data API `videos.list` status resource. Fail closed unless `madeForKids` is explicitly false and `embeddable` is true. The API key stays in the API process; eligibility responses are not persisted.
- Synchronize room play, pause, seek, supported playback rates, and repeat through the official player API. Keep captions and quality selection in YouTube's native controls. Recovery prompts require a user action when browser autoplay policy blocks playback. Automatic synchronization plays only while more than half of the player is visible.
- Provide Watch privacy/terms and Google/YouTube privacy/terms disclosures, and retain a link to open the video on YouTube when embedding is disabled or unavailable.
- Keep API eligibility throttling process-local at 60 requests per account per hour and 4,000 requests per API process per Pacific quota day, with a bounded tracked-user map. This does not enforce a shared budget across replicas or restarts; use shared quota state or a single API process before scaling this integration.
- Web is the first client. Do not claim Tauri or Android support until they have independent player adapters and their own runtime verification.

## Verification and limitations

API and Web typechecks and the Web production build must pass before commit. No provider key is checked into source or shipped in the Web bundle. Without a configured, Google-Cloud-restricted `YOUTUBE_DATA_API_KEY`, eligibility returns unavailable and the video can only be opened on YouTube. Provider calls, policy behavior, autoplay, mobile layout, and synchronized playback remain unverified until a key and browser runtime are available. No tests are added or run for this milestone.

## References

- [YouTube IFrame Player API](https://developers.google.com/youtube/iframe_api_reference)
- [YouTube Required Minimum Functionality](https://developers.google.com/youtube/terms/required-minimum-functionality)
- [YouTube Developer Policies](https://developers.google.com/youtube/terms/developer-policies)
- [Made for Kids status](https://developers.google.com/youtube/data/guides/made_for_kids_status)
- [Privacy-enhanced mode](https://support.google.com/youtube/answer/171780?expand=PrivacyEnhancedMode&hl=en)
