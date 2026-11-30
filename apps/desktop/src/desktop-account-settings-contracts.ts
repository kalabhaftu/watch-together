export const dataSaverModes = ['auto', 'high', 'balanced', 'data-saver', 'extreme'] as const;
export type DataSaverMode = (typeof dataSaverModes)[number];

export type AccountSettings = {
  showPresenceToFriends: boolean;
  customStatus: string | null;
  dataSaverMode: DataSaverMode;
};

function isDataSaverMode(value: unknown): value is DataSaverMode {
  return typeof value === 'string' && dataSaverModes.includes(value as DataSaverMode);
}

export function readAccountSettings(value: unknown): AccountSettings | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const response = value as Record<string, unknown>;
  if (Object.keys(response).length !== 1 || !('settings' in response)) return null;
  const settings = response.settings;
  if (typeof settings !== 'object' || settings === null || Array.isArray(settings)) return null;
  const setting = settings as Record<string, unknown>;
  const customStatus = setting.customStatus;
  if (
    Object.keys(setting).length !== 3 ||
    typeof setting.showPresenceToFriends !== 'boolean' ||
    !isDataSaverMode(setting.dataSaverMode) ||
    (customStatus !== null && (
      typeof customStatus !== 'string' ||
      customStatus.length === 0 ||
      customStatus !== customStatus.trim() ||
      Array.from(customStatus).length > 80 ||
      /[\u0000-\u001f\u007f-\u009f]/u.test(customStatus)
    ))
  ) return null;
  return {
    showPresenceToFriends: setting.showPresenceToFriends,
    customStatus: customStatus as string | null,
    dataSaverMode: setting.dataSaverMode,
  };
}
