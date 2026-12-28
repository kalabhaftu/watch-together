'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  loadNotificationPreferences,
  NotificationRequestError,
  updateNotificationPreferences,
} from './notifications-client';
import type { UnifiedNotificationPreferences } from '../../../../../packages/contracts/notification-unified-preferences';

type PreferencesState = 'loading' | 'ready' | 'signed-out' | 'unavailable';
type PreferenceKey = keyof UnifiedNotificationPreferences;

export function useNotificationPreferences() {
  const [preferences, setPreferences] = useState<UnifiedNotificationPreferences | null>(null);
  const [preferencesState, setPreferencesState] = useState<PreferencesState>('loading');
  const [preferencesError, setPreferencesError] = useState('');
  const [preferenceAction, setPreferenceAction] = useState<PreferenceKey | null>(null);
  const requestVersionRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  const refreshPreferences = useCallback(async () => {
    const requestVersion = ++requestVersionRef.current;
    setPreferencesState((current) => current === 'ready' ? current : 'loading');
    setPreferencesError('');
    try {
      const result = await loadNotificationPreferences();
      if (!mountedRef.current || requestVersion !== requestVersionRef.current) return;
      setPreferences(result);
      setPreferencesState('ready');
    } catch (cause) {
      if (!mountedRef.current || requestVersion !== requestVersionRef.current) return;
      if (cause instanceof NotificationRequestError && cause.status === 401) {
        setPreferences(null);
        setPreferencesState('signed-out');
      } else {
        setPreferencesState((current) => current === 'ready' ? current : 'unavailable');
        setPreferencesError(cause instanceof NotificationRequestError ? cause.message : 'Could not load notification preferences.');
      }
    }
  }, []);

  useEffect(() => { void refreshPreferences(); }, [refreshPreferences]);

  const updatePreference = useCallback(async (key: PreferenceKey, value: boolean) => {
    if (!preferences || preferenceAction) return;
    const previous = preferences;
    const patch: Partial<UnifiedNotificationPreferences> = { [key]: value };
    setPreferenceAction(key);
    setPreferences({ ...previous, [key]: value });
    setPreferencesError('');
    try {
      const result = await updateNotificationPreferences(patch);
      if (!mountedRef.current) return;
      setPreferences(result);
    } catch (cause) {
      if (!mountedRef.current) return;
      setPreferences(previous);
      if (cause instanceof NotificationRequestError && cause.status === 401) setPreferencesState('signed-out');
      setPreferencesError(cause instanceof NotificationRequestError ? cause.message : 'Could not save that preference.');
    } finally {
      if (mountedRef.current) setPreferenceAction(null);
    }
  }, [preferences, preferenceAction]);

  return {
    preferences,
    preferencesState,
    preferencesError,
    preferenceAction,
    refreshPreferences,
    updatePreference,
  };
}
