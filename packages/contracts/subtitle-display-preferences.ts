import type { SubtitleAppearance, SubtitleFontSize } from './subtitles';

export type SubtitleDisplayPreferences = {
  enabled: boolean;
  fontSize: SubtitleFontSize;
  appearance: SubtitleAppearance;
};

export const DEFAULT_SUBTITLE_DISPLAY_PREFERENCES: SubtitleDisplayPreferences = {
  enabled: true,
  fontSize: 'medium',
  appearance: 'standard',
};

/** Reads display choices only. File names, URLs and account data are excluded. */
export function readSubtitleDisplayPreferences(value: string | null): SubtitleDisplayPreferences {
  if (!value) return { ...DEFAULT_SUBTITLE_DISPLAY_PREFERENCES };
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { ...DEFAULT_SUBTITLE_DISPLAY_PREFERENCES };
    const record = parsed as Record<string, unknown>;
    return {
      enabled: typeof record.enabled === 'boolean' ? record.enabled : DEFAULT_SUBTITLE_DISPLAY_PREFERENCES.enabled,
      fontSize: record.fontSize === 'small' || record.fontSize === 'medium' || record.fontSize === 'large'
        ? record.fontSize : DEFAULT_SUBTITLE_DISPLAY_PREFERENCES.fontSize,
      appearance: record.appearance === 'standard' || record.appearance === 'high-contrast'
        ? record.appearance : DEFAULT_SUBTITLE_DISPLAY_PREFERENCES.appearance,
    };
  } catch {
    return { ...DEFAULT_SUBTITLE_DISPLAY_PREFERENCES };
  }
}
