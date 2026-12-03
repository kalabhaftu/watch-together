import {
  dataSaverModes,
  isDataSaverMode,
  type AccountSettings,
  type DataSaverMode,
} from '../../../../packages/contracts/account-settings.js';

export { dataSaverModes, isDataSaverMode };
export type { DataSaverMode };

export type UpdateProfileInput = { username?: string; displayName?: string };

export type UpdateSettingsInput = {
  showPresenceToFriends?: boolean;
  customStatus?: string | null;
  dataSaverMode?: DataSaverMode;
};

export type UserSettings = AccountSettings;
