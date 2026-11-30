import { useEffect, useRef, useState, type Dispatch, type FormEvent, type SetStateAction } from 'react';
import { invoke } from '@tauri-apps/api/core';
import type { DesktopAction, DesktopUser } from './desktop-contracts';

type PresenceSettings = { showPresenceToFriends: boolean; customStatus: string | null };

type DesktopAccountSettingsOptions = {
  user: DesktopUser | null;
  apiOrigin: string;
  setUser: Dispatch<SetStateAction<DesktopUser | null>>;
  setAction: Dispatch<SetStateAction<DesktopAction>>;
  setError: Dispatch<SetStateAction<string>>;
  setNotice: Dispatch<SetStateAction<string>>;
  readableError(error: unknown): string;
};

function readPresenceSettings(value: unknown): PresenceSettings | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const response = value as Record<string, unknown>;
  if (Object.keys(response).length !== 1 || !('settings' in response)) return null;
  const settings = response.settings;
  if (typeof settings !== 'object' || settings === null || Array.isArray(settings)) return null;
  const setting = settings as Record<string, unknown>;
  const customStatus = setting.customStatus;
  if (
    Object.keys(setting).length !== 2 ||
    typeof setting.showPresenceToFriends !== 'boolean' ||
    (customStatus !== null && (
      typeof customStatus !== 'string' ||
      customStatus.length === 0 ||
      customStatus !== customStatus.trim() ||
      Array.from(customStatus).length > 80 ||
      /[\u0000-\u001f\u007f-\u009f]/u.test(customStatus)
    ))
  ) return null;
  return {
    showPresenceToFriends: setting.showPresenceToFriends as boolean,
    customStatus: customStatus as string | null,
  };
}

export function useDesktopAccountSettings({
  user,
  apiOrigin,
  setUser,
  setAction,
  setError,
  setNotice,
  readableError,
}: DesktopAccountSettingsOptions) {
  const [runtime, setRuntime] = useState('');
  const [profileUsername, setProfileUsername] = useState('');
  const [profileDisplayName, setProfileDisplayName] = useState('');
  const [showPresenceToFriends, setShowPresenceToFriends] = useState<boolean | null>(null);
  const [customStatus, setCustomStatus] = useState('');
  const [savedCustomStatus, setSavedCustomStatus] = useState<string | null>(null);
  const [customStatusMessage, setCustomStatusMessage] = useState('');
  const [presenceSettingsLoading, setPresenceSettingsLoading] = useState(false);
  const [presenceSettingsSaving, setPresenceSettingsSaving] = useState(false);
  const [presenceSettingsError, setPresenceSettingsError] = useState('');
  const [presenceSettingsReload, setPresenceSettingsReload] = useState(0);
  const presenceSettingsGeneration = useRef(0);
  const userId = user?.id;

  useEffect(() => {
    if (!user) return;
    setProfileUsername(user.profile.username);
    setProfileDisplayName(user.profile.displayName);
    void invoke<string>('desktop_runtime_info').then(setRuntime).catch(() => setRuntime(''));
  }, [user]);

  useEffect(() => {
    const generation = ++presenceSettingsGeneration.current;
    if (!userId) {
      setShowPresenceToFriends(null);
      setCustomStatus('');
      setSavedCustomStatus(null);
      setCustomStatusMessage('');
      setPresenceSettingsLoading(false);
      setPresenceSettingsSaving(false);
      setPresenceSettingsError('');
      return () => { presenceSettingsGeneration.current += 1; };
    }

    setShowPresenceToFriends(null);
    setCustomStatus('');
    setSavedCustomStatus(null);
    setCustomStatusMessage('');
    setPresenceSettingsLoading(true);
    setPresenceSettingsSaving(false);
    setPresenceSettingsError('');
    void invoke<unknown>('desktop_get_settings')
      .then((result) => {
        if (presenceSettingsGeneration.current !== generation) return;
        const setting = readPresenceSettings(result);
        if (setting === null) throw new Error('The account service returned unexpected privacy settings.');
        setShowPresenceToFriends(setting.showPresenceToFriends);
        setCustomStatus(setting.customStatus ?? '');
        setSavedCustomStatus(setting.customStatus);
      })
      .catch((cause: unknown) => {
        if (presenceSettingsGeneration.current === generation) setPresenceSettingsError(readableError(cause));
      })
      .finally(() => {
        if (presenceSettingsGeneration.current === generation) setPresenceSettingsLoading(false);
      });
    return () => { presenceSettingsGeneration.current += 1; };
  }, [userId, apiOrigin, presenceSettingsReload, readableError]);

  const updatePresenceVisibility = async (showPresence: boolean) => {
    if (presenceSettingsSaving || showPresenceToFriends === null || !userId) return;
    const generation = presenceSettingsGeneration.current;
    setPresenceSettingsSaving(true);
    setPresenceSettingsError('');
    try {
      const result = await invoke<unknown>('desktop_update_settings', {
        showPresenceToFriends: showPresence,
      });
      if (presenceSettingsGeneration.current !== generation) return;
      const setting = readPresenceSettings(result);
      if (setting === null) throw new Error('The account service returned unexpected privacy settings.');
      setShowPresenceToFriends(setting.showPresenceToFriends);
      setCustomStatus(setting.customStatus ?? '');
      setSavedCustomStatus(setting.customStatus);
    } catch (cause) {
      if (presenceSettingsGeneration.current === generation) {
        setPresenceSettingsError(readableError(cause));
      }
    } finally {
      if (presenceSettingsGeneration.current === generation) setPresenceSettingsSaving(false);
    }
  };

  const updateCustomStatus = async (value: string | null) => {
    const normalized = value?.trim() || null;
    if (
      presenceSettingsSaving ||
      presenceSettingsLoading ||
      showPresenceToFriends === null ||
      !userId ||
      normalized === savedCustomStatus
    ) return;
    const generation = presenceSettingsGeneration.current;
    setPresenceSettingsSaving(true);
    setPresenceSettingsError('');
    setCustomStatusMessage('');
    try {
      const result = await invoke<unknown>('desktop_update_custom_status', { customStatus: normalized });
      if (presenceSettingsGeneration.current !== generation) return;
      const setting = readPresenceSettings(result);
      if (setting === null) throw new Error('The account service returned unexpected privacy settings.');
      setShowPresenceToFriends(setting.showPresenceToFriends);
      setCustomStatus(setting.customStatus ?? '');
      setSavedCustomStatus(setting.customStatus);
      setCustomStatusMessage(normalized === null ? 'Custom status cleared.' : 'Custom status updated.');
    } catch (cause) {
      if (presenceSettingsGeneration.current === generation) setPresenceSettingsError(readableError(cause));
    } finally {
      if (presenceSettingsGeneration.current === generation) setPresenceSettingsSaving(false);
    }
  };

  const saveCustomStatus = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void updateCustomStatus(customStatus.trim() || null);
  };

  const editCustomStatus = (value: string) => {
    const cleaned = value.replace(/[\u0000-\u001f\u007f-\u009f]/gu, '');
    setCustomStatus(Array.from(cleaned).slice(0, 80).join(''));
    setCustomStatusMessage('');
  };

  const saveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAction('save-profile');
    setError('');
    setNotice('');
    try {
      const result = await invoke<{ user: DesktopUser }>('desktop_update_profile', {
        username: profileUsername.trim(),
        displayName: profileDisplayName.trim(),
      });
      setUser(result.user);
      setNotice('Profile updated.');
    } catch (cause) {
      setError(readableError(cause));
    } finally {
      setAction(null);
    }
  };

  return {
    runtime,
    profileUsername,
    profileDisplayName,
    setProfileUsername,
    setProfileDisplayName,
    saveProfile,
    customStatus,
    savedCustomStatus,
    customStatusMessage,
    editCustomStatus,
    saveCustomStatus,
    updateCustomStatus,
    showPresenceToFriends,
    presenceSettingsLoading,
    presenceSettingsSaving,
    presenceSettingsError,
    updatePresenceVisibility,
    reloadPresenceSettings: () => setPresenceSettingsReload((value) => value + 1),
  };
}
