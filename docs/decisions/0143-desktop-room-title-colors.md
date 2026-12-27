# Desktop room title colors

## Decision

The desktop client uses the existing room title color API and shared TypeScript contract. Tauri validates the room identifier, color and response before returning data to the renderer. Room owners can save or reset the color in settings. Members see the title color with a readability adjustment against the desktop surface.

The server remains responsible for authorization. Refreshing the room also reloads the title color.

## Verification

Desktop TypeScript and offline locked Rust checks passed. Native WebView rendering and live cross-client updates remain unverified.
