'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { SubtitleAppearance, SubtitleFontSize } from '../../../../../../packages/contracts/subtitles';

type Preferences = { enabled: boolean; fontSize: SubtitleFontSize; appearance: SubtitleAppearance };
const STORAGE_KEY = 'watch:subtitle-display:v1';
const DEFAULTS: Preferences = { enabled: true, fontSize: 'medium', appearance: 'standard' };

function readPreferences(value: string | null): Preferences {
  if (!value) return DEFAULTS;
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return DEFAULTS;
    const record = parsed as Record<string, unknown>;
    return {
      enabled: typeof record.enabled === 'boolean' ? record.enabled : DEFAULTS.enabled,
      fontSize: record.fontSize === 'small' || record.fontSize === 'medium' || record.fontSize === 'large'
        ? record.fontSize : DEFAULTS.fontSize,
      appearance: record.appearance === 'standard' || record.appearance === 'high-contrast'
        ? record.appearance : DEFAULTS.appearance,
    };
  } catch {
    return DEFAULTS;
  }
}

/** Stores display settings on this device. Subtitle files and URLs are never stored. */
export function useSubtitleDisplayPreferences() {
  const [preferences, setPreferences] = useState<Preferences>(DEFAULTS);
  const current = useRef<Preferences>(DEFAULTS);

  useEffect(() => {
    const apply = (value: string | null) => {
      current.current = readPreferences(value);
      setPreferences(current.current);
    };
    try { apply(window.localStorage.getItem(STORAGE_KEY)); } catch { /* Storage may be unavailable. */ }
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY || event.key === null) apply(event.newValue);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const update = useCallback((patch: Partial<Preferences>) => {
    current.current = { ...current.current, ...patch };
    setPreferences(current.current);
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(current.current)); } catch { /* Keep in memory. */ }
  }, []);

  const setEnabled = useCallback((enabled: boolean) => update({ enabled }), [update]);
  const setFontSize = useCallback((fontSize: SubtitleFontSize) => update({ fontSize }), [update]);
  const setAppearance = useCallback((appearance: SubtitleAppearance) => update({ appearance }), [update]);
  return { ...preferences, setEnabled, setFontSize, setAppearance };
}
