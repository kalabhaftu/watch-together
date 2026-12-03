import { useCallback, useEffect, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { readAccountSettings } from '../../../packages/contracts/account-settings';

type DesktopAccountSettingsSnapshotOptions = {
  userId: string | undefined;
  apiOrigin: string;
  readableError(error: unknown): string;
};

export function useDesktopAccountSettingsSnapshot({
  userId,
  apiOrigin,
  readableError,
}: DesktopAccountSettingsSnapshotOptions) {
  const [showPresenceToFriends, setShowPresenceToFriends] = useState<boolean | null>(null);
  const [customStatus, setCustomStatus] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [reloadVersion, setReloadVersion] = useState(0);
  const [loadRevision, setLoadRevision] = useState(0);
  const [snapshotRevision, setSnapshotRevision] = useState(0);
  const generation = useRef(0);
  const savingRef = useRef(false);

  const applySnapshot = useCallback((value: unknown) => {
    const settings = readAccountSettings(value);
    if (settings === null) throw new Error('The account service returned unexpected privacy settings.');
    setShowPresenceToFriends(settings.showPresenceToFriends);
    setCustomStatus(settings.customStatus);
    setSnapshotRevision((value) => value + 1);
  }, []);

  useEffect(() => {
    const requestGeneration = ++generation.current;
    setLoadRevision((value) => value + 1);
    if (!userId) {
      setShowPresenceToFriends(null);
      setCustomStatus(null);
      setLoading(false);
      setSaving(savingRef.current);
      setError('');
      return () => { generation.current += 1; };
    }

    setShowPresenceToFriends(null);
    setCustomStatus(null);
    setLoading(true);
    setSaving(savingRef.current);
    setError('');
    void invoke<unknown>('desktop_get_settings')
      .then((result) => {
        if (generation.current !== requestGeneration) return;
        applySnapshot(result);
      })
      .catch((cause: unknown) => {
        if (generation.current === requestGeneration) setError(readableError(cause));
      })
      .finally(() => {
        if (generation.current === requestGeneration) setLoading(false);
      });
    return () => { generation.current += 1; };
  }, [userId, apiOrigin, reloadVersion, readableError, applySnapshot]);

  const updatePresenceVisibility = useCallback(async (showPresence: boolean) => {
    if (savingRef.current || loading || showPresenceToFriends === null || !userId) return false;
    const requestGeneration = generation.current;
    savingRef.current = true;
    setSaving(true);
    setError('');
    try {
      const result = await invoke<unknown>('desktop_update_settings', {
        showPresenceToFriends: showPresence,
      });
      if (generation.current !== requestGeneration) return false;
      applySnapshot(result);
      return true;
    } catch (cause) {
      if (generation.current === requestGeneration) setError(readableError(cause));
      return false;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }, [applySnapshot, loading, readableError, showPresenceToFriends, userId]);

  const updateCustomStatus = useCallback(async (customStatusValue: string | null) => {
    const normalized = customStatusValue?.trim() || null;
    if (
      savingRef.current ||
      loading ||
      showPresenceToFriends === null ||
      !userId ||
      normalized === customStatus
    ) return false;
    const requestGeneration = generation.current;
    savingRef.current = true;
    setSaving(true);
    setError('');
    try {
      const result = await invoke<unknown>('desktop_update_custom_status', { customStatus: normalized });
      if (generation.current !== requestGeneration) return false;
      applySnapshot(result);
      return true;
    } catch (cause) {
      if (generation.current === requestGeneration) setError(readableError(cause));
      return false;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }, [applySnapshot, customStatus, loading, readableError, showPresenceToFriends, userId]);

  return {
    showPresenceToFriends,
    savedCustomStatus: customStatus,
    snapshotRevision,
    loadRevision,
    loading,
    saving,
    error,
    updatePresenceVisibility,
    updateCustomStatus,
    reload: () => setReloadVersion((value) => value + 1),
  };
}
