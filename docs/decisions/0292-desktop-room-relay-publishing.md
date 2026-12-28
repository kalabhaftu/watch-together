# Desktop room relay publishing

Desktop can publish a selected, playable local file to the room HLS relay. A hidden video captures the file while it is playing. The capture follows the local reference until the room switches to the relay. The owner can restore the original local source when stopping publication.

MediaBunny 1.61.3 encodes the captured stream. The desktop lockfile uses the same pinned package and integrity values as Web. Native commands keep the authenticated API cookie in Rust, validate room and account identifiers, and bound each uploaded file. The API enforces room ownership and validates playlist contents.

Desktop TypeScript and offline locked Cargo checks passed. The new package and its two type dependencies matched the integrity values in both lockfiles. The offline pnpm lockfile check could not complete its supply-chain metadata check because the local cache lacked metadata for existing packages. WebView capture, encoding and cross-client playback remain unverified at runtime.
