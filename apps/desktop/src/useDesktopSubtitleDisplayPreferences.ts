import { useCallback, useEffect, useRef, useState } from 'react';
import type { SubtitleAppearance, SubtitleFontSize } from '../../../packages/contracts/subtitles';
import { DEFAULT_SUBTITLE_DISPLAY_PREFERENCES, readSubtitleDisplayPreferences, type SubtitleDisplayPreferences } from '../../../packages/contracts/subtitle-display-preferences';

const STORAGE_KEY = 'watch:subtitle-display:v1';

/** Stores display choices only. Files, track URLs and account data stay out of storage. */
export function useDesktopSubtitleDisplayPreferences() {
  const [preferences, setPreferences] = useState<SubtitleDisplayPreferences>(DEFAULT_SUBTITLE_DISPLAY_PREFERENCES);
  const current = useRef<SubtitleDisplayPreferences>(DEFAULT_SUBTITLE_DISPLAY_PREFERENCES);

  useEffect(() => {
    const apply = (value: string | null) => {
      current.current = readSubtitleDisplayPreferences(value);
      setPreferences(current.current);
    };
    try { apply(window.localStorage.getItem(STORAGE_KEY)); } catch { /* Storage may be unavailable. */ }
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY || event.key === null) apply(event.newValue);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const update = useCallback((patch: Partial<SubtitleDisplayPreferences>) => {
    current.current = { ...current.current, ...patch };
    setPreferences(current.current);
    try {
      const { enabled, fontSize, appearance } = current.current;
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ enabled, fontSize, appearance }));
    } catch { /* Keep preferences in memory. */ }
  }, []);

  const setEnabled = useCallback((enabled: boolean) => update({ enabled }), [update]);
  const setFontSize = useCallback((fontSize: SubtitleFontSize) => update({ fontSize }), [update]);
  const setAppearance = useCallback((appearance: SubtitleAppearance) => update({ appearance }), [update]);
  return { ...preferences, setEnabled, setFontSize, setAppearance };
}
