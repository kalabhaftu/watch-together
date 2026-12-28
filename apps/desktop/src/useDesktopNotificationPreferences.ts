import { invoke } from '@tauri-apps/api/core';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  readUnifiedNotificationPreferences,
  type UnifiedNotificationPreferences,
} from '../../../packages/contracts/notification-unified-preferences';

type LoadState = 'loading' | 'ready' | 'signed-out' | 'unavailable';
type PreferenceKey = keyof UnifiedNotificationPreferences;

function isUnauthorized(error: unknown): boolean {
  if (typeof error === 'string') return /(?:401|unauthori[sz]ed|sign in)/iu.test(error);
  if (typeof error !== 'object' || error === null) return false;
  const value = error as Record<string, unknown>;
  return value.status === 401 || value.code === 'unauthorized';
}

function readableError(error: unknown): string {
  if (typeof error === 'string' && error.trim()) return error;
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') return error.message;
  return 'The notification settings service could not complete the request. Try again.';
}

export function useDesktopNotificationPreferences() {
  const [state, setState] = useState<LoadState>('loading');
  const [preferences, setPreferences] = useState<UnifiedNotificationPreferences | null>(null);
  const [saving, setSaving] = useState<PreferenceKey | null>(null);
  const [error, setError] = useState('');
  const mountedRef = useRef(false);
  const requestVersionRef = useRef(0);

  const load = useCallback(async (initial = false) => {
    const requestVersion = ++requestVersionRef.current;
    if (initial) setState('loading');
    setError('');
    try {
      const response: unknown = await invoke('desktop_get_unified_notification_preferences');
      const nextPreferences = readUnifiedNotificationPreferences(response);
      if (!nextPreferences) throw new Error('The notification preferences service returned an unexpected response.');
      if (!mountedRef.current || requestVersion !== requestVersionRef.current) return;
      setPreferences(nextPreferences);
      setState('ready');
    } catch (cause) {
      if (!mountedRef.current || requestVersion !== requestVersionRef.current) return;
      if (isUnauthorized(cause)) {
        setPreferences(null);
        setState('signed-out');
      } else {
        setState((current) => current === 'ready' ? current : 'unavailable');
      }
      setError(readableError(cause));
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void load(true);
    return () => {
      mountedRef.current = false;
      requestVersionRef.current += 1;
    };
  }, [load]);

  const update = useCallback(async (key: PreferenceKey, value: boolean) => {
    if (!preferences || saving) return;
    const previous = preferences;
    const changes: Partial<UnifiedNotificationPreferences> = { [key]: value };
    setSaving(key);
    setPreferences({ ...previous, [key]: value });
    setError('');
    try {
      const response: unknown = await invoke('desktop_update_unified_notification_preferences', { changes });
      const nextPreferences = readUnifiedNotificationPreferences(response);
      if (!nextPreferences) throw new Error('The notification preferences service returned an unexpected response.');
      if (!mountedRef.current) return;
      setPreferences(nextPreferences);
      setState('ready');
    } catch (cause) {
      if (!mountedRef.current) return;
      setPreferences(previous);
      if (isUnauthorized(cause)) setState('signed-out');
      setError(readableError(cause));
    } finally {
      if (mountedRef.current) setSaving(null);
    }
  }, [preferences, saving]);

  return { state, preferences, saving, error, load, update };
}
