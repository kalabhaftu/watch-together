export type UpdateProfileInput = { username?: string; displayName?: string };

export const dataSaverModes = ['auto', 'high', 'balanced', 'data-saver', 'extreme'] as const;
export type DataSaverMode = (typeof dataSaverModes)[number];

export function isDataSaverMode(value: unknown): value is DataSaverMode {
  return typeof value === 'string' && dataSaverModes.includes(value as DataSaverMode);
}

export type UpdateSettingsInput = {
  showPresenceToFriends?: boolean;
  customStatus?: string | null;
  dataSaverMode?: DataSaverMode;
};

export type UserSettings = {
  showPresenceToFriends: boolean;
  customStatus: string | null;
  dataSaverMode: DataSaverMode;
};
