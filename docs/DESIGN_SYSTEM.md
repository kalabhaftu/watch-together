# Watch design system

## Desktop layout

The independent Tauri/React client follows the Web palette, typography and spacing using shared tokens and a locally hosted Instrument Sans font. Its [navigation](../apps/desktop/src/DesktopNavigation.tsx) groups destinations by task and collapses to icons in narrower windows. Very narrow windows use a navigation drawer. The [room workspace](../apps/desktop/src/DesktopRoomWorkspace.tsx) places playback and call controls beside a persistent chat, people, room and settings panel. The panel stacks below the stage when the available content width is limited. Native window and device behavior still require review.

The web interface gives playback and conversation the most space. Keep the player, the current room and the next useful action easy to find. Show counts, progress, availability and names from real data. When a list is empty, name what belongs there and offer an action the user can take.

## Web layout

- [Navigation](../apps/web/src/app/styles/navigation.css) uses a 220 px sidebar that collapses to 72 px above 860 px. At 860 px and below, a five-position bottom bar and a navigation drawer take over. Leave space below content for the bar and the device safe area.
- [Home](../apps/web/src/app/styles/shell-home.css) reserves its largest type for the opening panel. Inside the app, use short page titles, compact section headings and direct action labels. Avoid repeating a heading as a paragraph.
- In rooms, one header line holds the back link, room name and member meta, icon-only page search, app-wide network indicator and profile. Keep transport controls next to the picture and the composer next to the message history. Message actions and reactions open from a right-click or actions-button context menu; edit and delete confirmation stay inline. Call participants and settings live in a Call tab beside Chat while a call is active, and shared cameras/screens appear in the stage's Call media view with grid/focused/fullscreen tile controls and per-participant mute. The virtual browser opens in the player stage through a Player/Call media/Virtual browser switch. Fullscreen expands the player and chat workspace together with a resizable chat separator. Pins and message search open from the chat header. Keep secondary tools in their relevant sections. See [room layout](../apps/web/src/app/styles/room-workspace.css), [player controls](../apps/web/src/app/styles/player-transport.css) and [chat](../apps/web/src/app/styles/chat-social-messages.css).
- Use the same actions on narrow screens. Allow long names to wrap or truncate with an accessible full name. Keep scrollable lists and tool panels within their column.
- The [mobile Web styles](../apps/web/src/app/styles/mobile-web.css) account for safe areas and keyboard focus, compact the room stage selector, and keep chat beside the player on medium-width rooms with the navigation rail collapsed. Fullscreen stacks the stage and chat on narrow screens. Physical-device keyboard, touch and safe-area behavior still need review.

## Typography and surfaces

[Global CSS](../apps/web/src/app/globals.css) loads the generated shared tokens first. The [web foundation](../apps/web/src/app/styles/foundation.css) then overrides the font family and two text colors. The shared font token still names Inter. Web uses the locally hosted Latin variable **Instrument Sans**, upright weights 400–700, with system fallbacks. See the [font source and license](../apps/web/public/fonts/README.md).

| Element | Web treatment |
| --- | --- |
| Canvas and surfaces | Black canvas, `#0A0A0A` panels, `#121212` raised controls, `#1A1A1A` hover and `#262626` borders |
| Text | White primary, `#B6B6B6` secondary and `#959595` muted. Use tabular numerals for time and progress. |
| Type | 14 px body. Standard page headings scale from 28 to 36 px at weight 600 with a 1.15 line height. |
| Actions | White primary controls with black text. Use icons or words alongside semantic color to convey status. |
| Spacing and shape | Use the 4 px spacing scale. Shared corner radii are 4, 8 and 12 px plus a pill radius. The opening home panel uses 16 px. |
| Focus and motion | Global keyboard focus uses a 2 px white outline with 3 px offset. Standard press feedback scales to 97% over 120 ms only when motion is allowed. |

Use the pinned free Hugeicons packages in [the web package](../apps/web/package.json). Give icon-only buttons an accessible action name and hide decorative SVGs from assistive technology. Provide a visible focus indicator, allow room for 44 px touch targets and keep essential actions available without hover. Check contrast against the actual surface, especially over video and artwork.

## Brand files

Watch remains a working name. The [master mark](../assets/branding/mark.svg) pairs a vertical stroke with a rounded play outline in a 64-unit square. It inherits `currentColor` when embedded inline. The lowercase wordmark uses Instrument Sans 700 converted to paths, so the lettering renders independently of font loading. Keep each export’s aspect ratio.

| Location | Files and intended use |
| --- | --- |
| [Brand sources](../assets/branding/) | `mark.svg` and `wordmark.svg` with black and white SVG variants. Transparent black and white PNG marks at 32, 64, 128, 256, 512 and 1024 px. |
| [Web public assets](../apps/web/public/) | White `mark.svg` and `wordmark.svg` for dark surfaces. `favicon.svg` adapts to the browser’s color scheme. `favicon.ico` provides a raster fallback. [Page metadata](../apps/web/src/app/layout.tsx) also references the 180 px Apple touch icon. |
| [Web manifest](../apps/web/src/app/manifest.ts) | `icon-192.png`, `icon-512.png` and `pwa-icon.svg` for general use. `icon-maskable-512.png` has a full background and inset mark for launcher masks. |
| [Tauri icons](../apps/desktop/src-tauri/icons/) | `icon.png` and multiresolution `icon.ico`. |
| [Android foreground](../assets/branding/android-adaptive-foreground.svg) | Transparent 108-unit source for the native adaptive launcher icon. Pair it with a dark background. |

Android uses the generated shared tokens with the Web foundation's effective secondary and muted text colors. `WatchColors.kt` keeps those two overrides separate from generated tokens. Instrument Sans is bundled for Compose typography.

## Maintaining shared tokens

Edit [tokens.json](../packages/design-tokens/tokens.json) for cross-platform primitives. Keep web-specific overrides in the web foundation. Dimensions represent CSS or Compose dp/sp logical units, timing values use milliseconds and shadow descriptions use CSS syntax. From the repository root, regenerate and check the CSS, TypeScript, Kotlin, and legacy Dart outputs after a shared change.

```powershell
node packages/design-tokens/generate.mjs
node packages/design-tokens/generate.mjs --check
```

The responsive layouts describe the web client. Android still needs native theme and icon integration. Brand clearance, launcher rendering, assistive technology behavior and device-specific contrast require separate review. See [Progress](PROGRESS.md) for verification status.
