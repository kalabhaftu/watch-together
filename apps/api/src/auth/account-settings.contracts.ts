import {
  dataSaverModes,
  isDataSaverMode,
  isYouTubeControlsMode,
  youtubeControlsModes,
  type AccountSettings,
  type DataSaverMode,
  type YouTubeControlsMode,
} from '../../../../packages/contracts/account-settings.js';

export { dataSaverModes, isDataSaverMode, isYouTubeControlsMode, youtubeControlsModes };
export type { DataSaverMode, YouTubeControlsMode };

export type UpdateProfileInput = { username?: string; displayName?: string };

export type UpdateSettingsInput = {
  showPresenceToFriends?: boolean;
  customStatus?: string | null;
  dataSaverMode?: DataSaverMode;
  youtubeControlsMode?: YouTubeControlsMode;
};

export type UserSettings = AccountSettings;
