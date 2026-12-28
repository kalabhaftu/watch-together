export const dataSaverModes = ['auto', 'high', 'balanced', 'data-saver', 'extreme', 'audio-only'] as const;
export type DataSaverMode = (typeof dataSaverModes)[number];

export const youtubeControlsModes = ['watch', 'native', 'youtube'] as const;
export type YouTubeControlsMode = (typeof youtubeControlsModes)[number];

export type AccountSettings = {
  showPresenceToFriends: boolean;
  customStatus: string | null;
  dataSaverMode: DataSaverMode;
  youtubeControlsMode: YouTubeControlsMode;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

export function isDataSaverMode(value: unknown): value is DataSaverMode {
  return typeof value === 'string' && dataSaverModes.includes(value as DataSaverMode);
}

export function isYouTubeControlsMode(value: unknown): value is YouTubeControlsMode {
  return typeof value === 'string' && youtubeControlsModes.includes(value as YouTubeControlsMode);
}

export function isAccountCustomStatus(value: unknown): value is string | null {
  return value === null || (
    typeof value === 'string' &&
    value.length > 0 &&
    value === value.trim() &&
    Array.from(value).length <= 80 &&
    !/[\u0000-\u001f\u007f-\u009f]/u.test(value)
  );
}

/** Reads the authenticated account settings response shared by web and desktop. */
export function readAccountSettings(value: unknown): AccountSettings | null {
  if (!isRecord(value) || !hasExactKeys(value, ['settings']) || !isRecord(value.settings)) return null;

  const settings = value.settings;
  if (
    !hasExactKeys(settings, ['showPresenceToFriends', 'customStatus', 'dataSaverMode', 'youtubeControlsMode']) ||
    typeof settings.showPresenceToFriends !== 'boolean' ||
    !isAccountCustomStatus(settings.customStatus) ||
    !isDataSaverMode(settings.dataSaverMode) ||
    !isYouTubeControlsMode(settings.youtubeControlsMode)
  ) return null;

  return {
    showPresenceToFriends: settings.showPresenceToFriends,
    customStatus: settings.customStatus,
    dataSaverMode: settings.dataSaverMode,
    youtubeControlsMode: settings.youtubeControlsMode,
  };
}
