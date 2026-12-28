import { useCallback, useEffect, useState } from 'react';

function preferenceKey(accountId: string) {
  return `watch:desktop:media-cache:${accountId.toLowerCase()}`;
}

export function clearDesktopMediaCachePreference(accountId: string) {
  try { localStorage.removeItem(preferenceKey(accountId)); } catch { /* Storage may be unavailable. */ }
}

export function useDesktopMediaCachePreference(accountId: string) {
  const [preference, setPreference] = useState<{ accountId: string; enabled: boolean } | null>(null);
  useEffect(() => {
    let enabled = false;
    try { enabled = localStorage.getItem(preferenceKey(accountId)) === 'on'; } catch { /* Default to off. */ }
    setPreference({ accountId, enabled });
  }, [accountId]);
  const update = useCallback((enabled: boolean) => {
    setPreference({ accountId, enabled });
    try { localStorage.setItem(preferenceKey(accountId), enabled ? 'on' : 'off'); } catch { /* Keep the current view usable. */ }
  }, [accountId]);
  return { enabled: preference?.accountId === accountId && preference.enabled, update };
}
