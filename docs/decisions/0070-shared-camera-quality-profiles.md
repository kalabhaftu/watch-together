# ADR 0070: Shared camera capture quality profiles

- Status: Accepted for source implementation; desktop camera output remains unverified
- Date: 2026-12-17

## Context

Web already offers Automatic, Data saver, Standard, and High camera capture targets, mapped from the account Data Saver preference and optional approximate network information. Tauri previously requested a fixed 720p camera track. A shared policy avoids divergent account mappings and automatic thresholds across TypeScript clients.

## Decision

- Put the camera quality mode, account mapping, profile dimensions, and automatic estimate thresholds in the framework-neutral `packages/contracts/camera-capture-quality.ts` module. Web and Tauri consume this policy without importing framework modules.
- Map account `high` to High/720p, `balanced` to Standard/540p, `data-saver` and `extreme` to Data saver/180p, and `auto` to Automatic.
- Automatic selects 360p while checking, 540p when estimates are unsupported, 180p offline or on 2G/slow 2G/downlink at or below 0.5 Mbps, 360p when Save Data, 3G, or downlink below 1.5 Mbps applies, and 540p otherwise.
- Treat the estimate as a rough upload-capacity proxy. Describe profile dimensions as targets; browser constraints and device capabilities may produce different dimensions.
- Tauri reads account settings through its existing authenticated settings hook. Keep a room-local override for the current room session; freeze the actual profile for an active capture. Apply the selected profile at the next explicit camera start. Do not add live track restarts in this milestone.
- Keep quality selection user controlled, camera permission behind the explicit camera-on action, and the selector unavailable while capture is active.

## Consequences and limits

No dependency, API endpoint, or migration was added. The Web policy now delegates to the shared contract, and Tauri uses the same mapping and thresholds. Full desktop dependency resolution and Windows camera output remain unverified. Approximate downstream estimates do not measure upload bandwidth; Automatic only affects the next camera capture and does not change an active track.
