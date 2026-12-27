'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { NotificationRequestError } from './notifications-client';
import { loadCallAwareNotifications as loadNotifications } from '@/lib/direct-calls/notifications-client';

export function NotificationNavLink({ className = 'notification-nav-link', current = false, onNavigate, children }: {
  className?: string;
  current?: boolean;
  onNavigate?(): void;
  children?: ReactNode;
}) {
  const [unreadCount, setUnreadCount] = useState<number | null>(null);
  const mountedRef = useRef(false);

  const refreshCount = useCallback(async () => {
    if (!mountedRef.current || document.visibilityState !== 'visible') return;
    try {
      const result = await loadNotifications(1);
      if (mountedRef.current) setUnreadCount(result.unreadCount);
    } catch (cause) {
      if (mountedRef.current && cause instanceof NotificationRequestError && cause.status === 401) setUnreadCount(null);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const clearTimer = () => {
      if (timer !== null) clearTimeout(timer);
      timer = null;
    };
    const schedule = () => {
      clearTimer();
      if (document.visibilityState !== 'visible') return;
      timer = setTimeout(() => {
        void refreshCount().finally(schedule);
      }, 30_000);
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void refreshCount();
      schedule();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    if (document.visibilityState === 'visible') {
      void refreshCount();
      schedule();
    }
    return () => {
      mountedRef.current = false;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      clearTimer();
    };
  }, [refreshCount]);

  return (
    <Link
      className={className}
      href="/notifications"
      aria-label={unreadCount !== null && unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
      aria-current={current ? 'page' : undefined}
      onClick={onNavigate}
    >
      {children ?? 'Notifications'}
      {unreadCount !== null && unreadCount > 0 ? <span className="notification-nav-count">{unreadCount > 99 ? '99+' : unreadCount}</span> : null}
    </Link>
  );
}
