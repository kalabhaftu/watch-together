# ADR 0071: Shared screen-share quality profiles

- Status: Accepted for source implementation; desktop capture/encoding remains unverified
- Date: 2026-12-17

## Context

Web already offers Automatic, Extreme Data Saver, Data Saver, Standard, and High screen-share profiles with capture targets and LiveKit encoder caps. Tauri had a fixed 600 kbit/s/15 fps screen-share cap. Both clients use the shared account Data Saver preference and optional approximate WebView network estimates.

## Decision

- Keep screen-share mode mapping, profile dimensions, frame-rate targets, bitrate caps, and automatic thresholds in framework-neutral `packages/contracts/screen-share-quality.ts`.
- Map account `high` to High, `balanced` to Standard, `data-saver` to Data Saver, `extreme` to Extreme Data Saver, and `auto` to Automatic.
- Automatic chooses Data Saver while checking, Extreme Data Saver offline or on 2G/slow 2G/downlink at or below 0.5 Mbps, Data Saver when Save Data/3G/downlink below 1.5 Mbps applies, Standard when estimates are unsupported, and Standard otherwise.
- Use the pinned LiveKit preset targets: Extreme Data Saver 360p/3 fps/200 kbit/s; Data Saver 360p/15 fps/400 kbit/s; Standard 720p/15 fps/1.5 Mbit/s; High 1080p/30 fps/5 Mbit/s.
- Tauri reads the account preference from its existing authenticated settings hook. Manual profile changes override that default for the current room session.
- Freeze the selected profile when the user chooses a screen. Keep its preview private until explicit publish, apply capture constraints and encoder caps from the same profile, and disable profile changes until the preview/share stops. Screen audio remains opt-in.
- Treat estimated downstream quality as a rough upload proxy and requested dimensions as targets. Do not claim actual capture dimensions, bitrate, or network use from these values.

## Consequences and limits

No dependency, backend permission change, or migration was added. Web delegates profile selection to the shared contract while retaining LiveKit-specific capture settings and its Safari fallback. Tauri uses the same profiles for `getDisplayMedia` constraints and LiveKit publication. Windows WebView2 picker behavior, actual capture dimensions, encoder behavior, screen audio, and two-client playback remain unverified.
