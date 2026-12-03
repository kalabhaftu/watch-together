type AccountSettingsSnapshot = {
  showPresenceToFriends: boolean | null;
  loading: boolean;
  saving: boolean;
  error: string;
  updatePresenceVisibility(value: boolean): Promise<boolean>;
  reload(): void;
};

export function useDesktopPresencePrivacy(settings: AccountSettingsSnapshot) {
  return {
    showPresenceToFriends: settings.showPresenceToFriends,
    loading: settings.loading,
    saving: settings.saving,
    error: settings.error,
    updatePresenceVisibility: (value: boolean) => void settings.updatePresenceVisibility(value),
    reload: settings.reload,
  };
}
