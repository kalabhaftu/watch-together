import {
  isSharedBrowserScreenPreset, SHARED_BROWSER_SCREEN_PRESETS, type SharedBrowserScreenPreset,
} from './shared-browser.js';

export type SharedBrowserScreenPresetsResponse = { screenPresets: SharedBrowserScreenPreset[] };

/** Require a nonempty, ordered subset of the supported screen presets. */
export function readSharedBrowserScreenPresetsResponse(value: unknown): SharedBrowserScreenPresetsResponse | null {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== 1 ||
      !('screenPresets' in value) || !Array.isArray(value.screenPresets) || value.screenPresets.length < 1 ||
      value.screenPresets.length > SHARED_BROWSER_SCREEN_PRESETS.length) return null;
  const screenPresets: SharedBrowserScreenPreset[] = [];
  let previousIndex = -1;
  for (const screen of value.screenPresets as unknown[]) {
    if (!isSharedBrowserScreenPreset(screen)) return null;
    const index = SHARED_BROWSER_SCREEN_PRESETS.indexOf(screen);
    if (index <= previousIndex) return null;
    screenPresets.push(screen);
    previousIndex = index;
  }
  return { screenPresets };
}
