import { invoke } from '@tauri-apps/api/core';
import { useEffect, useRef, useState } from 'react';
import { readDesktopNotificationPage } from './desktop-notification-contracts';

function isUnauthorized(error: unknown): boolean {
  if (typeof error === 'string') return /(?:401|unauthori[sz]ed|sign in)/iu.test(error);
  if (typeof error !== 'object' || error === null) return false;
  const value = error as Record<string, unknown>;
  return value.status === 401 || value.code === 'unauthorized';
}

export function useDesktopNotificationUnreadCount() {
  const [unreadCount, setUnreadCount] = useState<number | null>(null);
  const mountedRef = useRef(false);
  const requestInFlightRef = useRef(false);
  const unauthorizedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const clearTimer = () => {
      if (timer !== null) clearTimeout(timer);
      timer = null;
    };

    const refresh = async () => {
      if (!mountedRef.current || unauthorizedRef.current || requestInFlightRef.current || document.visibilityState !== 'visible') return;
      requestInFlightRef.current = true;
      try {
        const response: unknown = await invoke('desktop_list_notifications', { page: 1 });
        const result = readDesktopNotificationPage(response);
        if (result && mountedRef.current) setUnreadCount(result.unreadCount);
      } catch (cause) {
        if (mountedRef.current && isUnauthorized(cause)) {
          unauthorizedRef.current = true;
          setUnreadCount(null);
        }
      } finally {
        requestInFlightRef.current = false;
      }
    };

    const schedule = () => {
      clearTimer();
      if (document.visibilityState !== 'visible' || unauthorizedRef.current) return;
      timer = setTimeout(() => {
        void refresh().finally(schedule);
      }, 30_000);
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void refresh();
      schedule();
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    if (document.visibilityState === 'visible') {
      void refresh();
      schedule();
    }
    return () => {
      mountedRef.current = false;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      clearTimer();
    };
  }, []);

  return unreadCount;
}
