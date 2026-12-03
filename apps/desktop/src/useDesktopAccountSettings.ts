import type { Dispatch, SetStateAction } from 'react';
import type { DesktopAction, DesktopUser } from './desktop-contracts';
import { useDesktopAccountProfile } from './useDesktopAccountProfile';
import { useDesktopAccountSettingsSnapshot } from './useDesktopAccountSettingsSnapshot';
import { useDesktopCustomStatus } from './useDesktopCustomStatus';
import { useDesktopPresencePrivacy } from './useDesktopPresencePrivacy';

type DesktopAccountSettingsOptions = {
  user: DesktopUser | null;
  apiOrigin: string;
  setUser: Dispatch<SetStateAction<DesktopUser | null>>;
  setAction: Dispatch<SetStateAction<DesktopAction>>;
  setError: Dispatch<SetStateAction<string>>;
  setNotice: Dispatch<SetStateAction<string>>;
  readableError(error: unknown): string;
};

export function useDesktopAccountSettings(options: DesktopAccountSettingsOptions) {
  const userId = options.user?.id;
  const profile = useDesktopAccountProfile(options);
  const settings = useDesktopAccountSettingsSnapshot({
    userId,
    apiOrigin: options.apiOrigin,
    readableError: options.readableError,
  });
  const customStatus = useDesktopCustomStatus({ userId, settings });
  const presencePrivacy = useDesktopPresencePrivacy(settings);

  return {
    runtime: profile.runtime,
    profileUsername: profile.username,
    profileDisplayName: profile.displayName,
    setProfileUsername: profile.setUsername,
    setProfileDisplayName: profile.setDisplayName,
    saveProfile: profile.saveProfile,
    customStatus: customStatus.customStatus,
    savedCustomStatus: customStatus.savedCustomStatus,
    customStatusMessage: customStatus.message,
    editCustomStatus: customStatus.editCustomStatus,
    saveCustomStatus: customStatus.saveCustomStatus,
    clearCustomStatus: customStatus.clearCustomStatus,
    showPresenceToFriends: presencePrivacy.showPresenceToFriends,
    presenceSettingsLoading: presencePrivacy.loading,
    presenceSettingsSaving: presencePrivacy.saving,
    presenceSettingsError: presencePrivacy.error,
    updatePresenceVisibility: presencePrivacy.updatePresenceVisibility,
    reloadPresenceSettings: presencePrivacy.reload,
  };
}
