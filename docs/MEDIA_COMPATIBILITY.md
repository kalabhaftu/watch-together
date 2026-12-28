# Media compatibility

This is a source-based description of the current playback paths. A recognized extension or accepted upload does not guarantee decoding on a device. The actual container, codecs, browser or OS media stack, network policy and provider permissions still matter.

## Server processing and private media

| Path | Containers and codecs | Limits |
| --- | --- | --- |
| Upload | MP4, M4V, MOV, WebM and MKV names are accepted with an MP4-family or EBML header check. | Header validation alone does not establish codec support or that a file is playable. FFprobe/FFmpeg must be able to read it for processing. |
| Original playback | Authenticated byte-range playback exposes MP4 and WebM originals. | MOV, M4V and MKV are not exposed through the original playback endpoint. They require a ready processed HLS rendition for this path. An MP4 or WebM can still contain codecs unsupported by the client. |
| Processed HLS | VOD playlists use fragmented MP4 initialization files and `.m4s` segments. Transcoding produces H.264 Main, 8-bit `yuv420p`, with AAC stereo when audio exists. Separate audio renditions can be produced. | The top rung may copy compatible H.264 video after profile, pixel-format and keyframe checks. Other rungs are encoded. Processing can fail or remain pending; a rendition is usable only when ready. |
| Shared subtitles | The API stores validated text WebVTT tracks. Client import accepts SRT or VTT and converts SRT to WebVTT. Library subtitle management is limited to MP4 and WebM names. | The persisted subset excludes arbitrary HTML and advanced rendering features. Subtitle upload is separate from embedded container subtitle tracks. |

The API authorizes private playback and room shares. HLS-only room shares require a ready rendition. A shared subtitle is a separate authorized resource. See [container validation](../apps/api/src/media-library/media-container-validation.ts), [original playback](../apps/api/src/media-library/media-content.controller.ts), [HLS transcoding](../apps/media-processor/src/hls-transcoder.ts), [remux checks](../apps/media-processor/src/remux-probe.ts) and [subtitle validation](../packages/contracts/subtitles.ts).

## Web

- **Direct files** use the browser video element. URL recognition includes MP4, M4V, WebM, Ogg, MOV, MKV, AVI, MPEG, 3GP, TS and common audio extensions. Recognition selects a playback path, and the browser may reject the actual format or codec. MP4 with H.264/AAC and WebM with VP8/VP9 and Opus are typical choices, subject to browser support.
- **HLS** `.m3u8` uses hls.js where available, with native HLS support on compatible browsers. Quality and audio selection depend on manifest tracks and player support. **DASH** `.mpd` uses Shaka Player where supported. Browser media APIs, codecs and cross-origin access must be available. Private processed media uses HLS.
- **Providers** YouTube uses its embedded player and eligibility checks. Other embed URLs may use an iframe, subject to the provider's embedding policy. Arbitrary streaming websites are not direct video sources. Provider login, region restrictions and DRM can prevent playback.
- **Subtitles** local SRT/VTT can be converted to WebVTT for the video element. Authorized shared WebVTT tracks can be displayed for eligible media. Provider captions remain controlled by the provider; local subtitle controls do not inject captions into its player.

Sources include [source classification](../apps/web/src/app/media-playback/media-source-kind.ts), [HLS adapter](../apps/web/src/app/media-playback/use-hls-media-source.ts), [DASH adapter](../apps/web/src/app/media-playback/use-dash-media-source.ts) and [room playback](../apps/web/src/app/rooms/%5Bid%5D/playback-player-view.tsx).

## Desktop

- **Direct files** use the Tauri WebView's HTML video element. Private originals support MP4 and WebM through an authorized local playback capability. MOV, M4V and MKV private assets can use ready HLS. Native codec availability varies with the OS and WebView runtime.
- **HLS** uses the desktop hls.js adapter or native HLS where available. Quality and audio options depend on the manifest and runtime. **DASH** has no dedicated desktop adapter in the current source, so a DASH URL depends on WebView native support and should not be assumed playable.
- **Providers** YouTube uses a dedicated synchronized player and eligibility checks. General embedded websites do not have the Web client's iframe fallback. Provider restrictions still apply.
- **Subtitles** local SRT/VTT is converted for HTML text tracks. Eligible shared WebVTT tracks are fetched through authorized paths. YouTube captions remain provider-controlled.

Sources include [desktop playback surface](../apps/desktop/src/DesktopPlaybackMediaSurface.tsx), [HLS adapter](../apps/desktop/src/useDesktopHlsMediaSource.ts) and [private playback commands](../apps/desktop/src-tauri/src/private_playback/commands.rs).

## Android

- **Direct files** use Media3 ExoPlayer. The app accepts MP4, M4V, MOV, WebM and MKV uploads. Private original playback is limited to MP4 and WebM, with processed HLS available for other accepted containers. Device decoders determine which codecs work.
- **HLS** and **DASH** Media3 modules are included for compatible URL manifests. Private HLS can fall back to the authorized original where supported. Live streams and unseekable media have different synchronization and seek limits from on-demand files.
- **Providers** YouTube uses the dedicated player bridge. Eligible embedded HTTPS pages use a WebView subject to provider policy. A WebView does not guarantee every provider or codec will work.
- **Subtitles** the app parses text SRT/VTT cues and renders them locally. Shared WebVTT is available for eligible assets and queue items. The parser strips markup and does not preserve full WebVTT layout or styling. Provider captions remain provider-controlled.

Sources include [Media3 dependencies](../apps/android/app/build.gradle.kts), [private playback availability](../apps/android/app/src/main/java/com/watch/app/feature/library/PrivateLibraryPlaybackAvailability.kt), [room playback](../apps/android/app/src/main/java/com/watch/app/feature/player/RoomPlaybackController.kt) and [subtitle parser](../apps/android/app/src/main/java/com/watch/app/feature/player/SubtitleParser.kt).

## Verification status

These are implementation capabilities, not a certified device or codec matrix. Consult [project progress](PROGRESS.md) for recorded checks. Native playback, real devices, provider eligibility, cross-origin streams, audio tracks and subtitle rendering require runtime verification on each target. The presence of a decoder dependency or successful typecheck does not verify playback.
