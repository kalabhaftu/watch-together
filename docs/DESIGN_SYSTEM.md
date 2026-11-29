# Design direction

**Watch** is a temporary working name, not a final brand decision. The mark combines two open arcs with a play symbol to suggest people sharing a screen. `assets/branding/mark.svg` is the original scalable source using `currentColor`; black and white versions are provided for contexts without inherited CSS color. `wordmark.svg` uses live text and may render differently if Inter is unavailable. Brand and trademark clearance has not been performed. Raster exports and platform-specific icon sets remain to be created and verified.

## Principles

- Let video and conversation take priority. Use true black for the canvas, restrained neutral surfaces, typography, and spacing to establish hierarchy.
- Use semantic colors sparingly, and pair color with text or an icon. Maintain contrast for actual foreground/background combinations; tokens alone do not guarantee WCAG compliance.
- Provide visible keyboard focus, accessible names, appropriately sized touch targets, and reduced-motion alternatives. Test these in real components.
- Use brief, purposeful transitions; respect reduced-motion preferences and avoid animation that interferes with playback or low-end devices.
- Use the official free Hugeicons integrations when the relevant clients are built; verify licensing and package versions then. Pro assets require a license.
- Inter is the intended typeface, with system fallbacks. A font file is not bundled yet; review licensing, local hosting, and subsetting during client implementation.

## Tokens

`packages/design-tokens/tokens.json` is the source of truth. Numeric spacing, radius, icon, and font-size values represent CSS pixels or Flutter logical pixels; motion values are milliseconds. Shadows are CSS descriptions, not Flutter `BoxShadow` objects. Generated files are platform primitives, not complete components or a Flutter theme.

After changing tokens, run `node packages/design-tokens/generate.mjs`. Run `node packages/design-tokens/generate.mjs --check` to check generated CSS, TypeScript, and Dart constants for drift. Flutter theme integration and component state behavior will be implemented and tested with the clients. Disabled opacity requires contrast testing in context.

The assets and tokens are an initial direction. No visual, accessibility, device, or cross-platform verification is claimed yet.
