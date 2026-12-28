import { invoke } from '@tauri-apps/api/core';
import { useEffect, useState } from 'react';
import { readUnifiedNotificationPreferences } from '../../../packages/contracts/notification-unified-preferences';
import { readDesktopNotificationPage } from './desktop-notification-contracts';
import { nativeNotificationStorageKey, permitsNativeNotification, type NativeNotificationSetting } from './desktop-native-notifications';

function readEnabled(key: string): boolean {
  try { return localStorage.getItem(key) === 'true'; } catch { return false; }
}

export function useDesktopNativeNotifications(origin: string, accountId: string | null): NativeNotificationSetting {
  const key = accountId ? nativeNotificationStorageKey(origin, accountId) : '';
  const [setting, setSetting] = useState({ key: '', available: false, enabled: false, message: '' });
  const available = Boolean(key) && setting.key === key && setting.available;
  const enabled = available && setting.enabled;

  useEffect(() => {
    let active = true;
    setSetting({ key, available: false, enabled: false, message: '' });
    if (key) void invoke<boolean>('desktop_native_notification_available').then((supported) => {
      if (active) setSetting({ key, available: supported, enabled: supported && readEnabled(key), message: '' });
    }).catch(() => { /* Unsupported or unavailable installations stay disabled. */ });
    return () => { active = false; };
  }, [key]);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    let initialized = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const seen = new Map<string, { updatedAt: number; unreadCount: number }>();
    let latestUpdate = 0;
    const refresh = async () => {
      try {
        const [feedResponse, preferencesResponse] = await Promise.all([
          invoke<unknown>('desktop_list_notifications', { page: 1 }),
          invoke<unknown>('desktop_get_unified_notification_preferences'),
        ]);
        if (!active) return;
        const feed = readDesktopNotificationPage(feedResponse);
        const preferences = readUnifiedNotificationPreferences(preferencesResponse);
        if (!feed || !preferences) return;
        let notify = false;
        let nextLatestUpdate = latestUpdate;
        for (const item of feed.items) {
          const updatedAt = Date.parse(item.updatedAt);
          const previous = seen.get(item.id);
          const fresh = previous
            ? updatedAt > previous.updatedAt || item.unreadCount > previous.unreadCount
            : updatedAt >= latestUpdate;
          if (initialized && fresh && item.readAt === null && permitsNativeNotification(item.kind, preferences)) notify = true;
          seen.set(item.id, { updatedAt, unreadCount: item.unreadCount });
          nextLatestUpdate = Math.max(nextLatestUpdate, updatedAt);
        }
        latestUpdate = nextLatestUpdate;
        initialized = true;
        while (seen.size > 500) {
          const oldest = seen.keys().next().value;
          if (oldest === undefined) break;
          seen.delete(oldest);
        }
        if (notify && active) {
          const shown = await invoke<boolean>('desktop_show_native_notification');
          if (!shown && active) setSetting((current) => current.key === key ? {
            ...current, available: false, enabled: false,
            message: 'Windows could not display the system notification. Check notification settings and the installed Start menu shortcut.',
          } : current);
        }
      } catch {
        // Do not show notifications without a verified session and preferences.
      } finally {
        if (active) timer = setTimeout(() => void refresh(), 30_000);
      }
    };
    void refresh();
    return () => { active = false; if (timer !== undefined) clearTimeout(timer); };
  }, [enabled, key]);

  const setEnabled = (value: boolean) => {
    if (!available) return;
    try { localStorage.setItem(key, String(value)); }
    catch {
      setSetting((current) => ({ ...current, message: 'The notification setting could not be saved on this device.' }));
      return;
    }
    setSetting((current) => current.key === key ? { ...current, enabled: value, message: '' } : current);
  };
  return { available, enabled, message: setting.key === key ? setting.message : '', setEnabled };
}
