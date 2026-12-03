import { useEffect, useState, type FormEvent } from 'react';

type AccountSettingsSnapshot = {
  savedCustomStatus: string | null;
  snapshotRevision: number;
  loadRevision: number;
  loading: boolean;
  saving: boolean;
  showPresenceToFriends: boolean | null;
  updateCustomStatus(value: string | null): Promise<boolean>;
};

type DesktopCustomStatusOptions = {
  userId: string | undefined;
  settings: AccountSettingsSnapshot;
};

export function useDesktopCustomStatus({ userId, settings }: DesktopCustomStatusOptions) {
  const [customStatus, setCustomStatus] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    setCustomStatus('');
    setMessage('');
  }, [settings.loadRevision, userId]);

  useEffect(() => {
    setCustomStatus(settings.savedCustomStatus ?? '');
  }, [settings.snapshotRevision]);

  const editCustomStatus = (value: string) => {
    const cleaned = value.replace(/[\u0000-\u001f\u007f-\u009f]/gu, '');
    setCustomStatus(Array.from(cleaned).slice(0, 80).join(''));
    setMessage('');
  };

  const updateCustomStatus = async (value: string | null) => {
    const normalized = value?.trim() || null;
    if (
      settings.loading ||
      settings.saving ||
      settings.showPresenceToFriends === null ||
      !userId ||
      normalized === settings.savedCustomStatus
    ) return;

    if (await settings.updateCustomStatus(normalized)) {
      setMessage(normalized === null ? 'Custom status cleared.' : 'Custom status updated.');
    }
  };

  const saveCustomStatus = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void updateCustomStatus(customStatus.trim() || null);
  };

  return {
    customStatus,
    savedCustomStatus: settings.savedCustomStatus,
    message,
    editCustomStatus,
    saveCustomStatus,
    clearCustomStatus: () => void updateCustomStatus(null),
  };
}
