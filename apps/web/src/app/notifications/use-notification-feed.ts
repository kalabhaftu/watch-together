'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { NotificationRequestError } from './notifications-client';
import {
  loadCallAwareNotifications as loadNotifications,
  markAllCallAwareNotificationsRead as markAllNotificationsRead,
  markCallAwareNotificationRead as markNotificationRead,
} from '@/lib/direct-calls/notifications-client';
import type { CallAwareNotificationItem as NotificationItem, CallAwareNotificationPage as NotificationPage } from '@/lib/direct-calls/notification-contract';

type FeedState = 'loading' | 'ready' | 'signed-out' | 'unavailable';

const notificationCountPluralRules = new Intl.PluralRules();

export function useNotificationFeed(pausePolling = false) {
  const [pageNumber, setPageNumber] = useState(1);
  const [feed, setFeed] = useState<NotificationPage | null>(null);
  const [feedState, setFeedState] = useState<FeedState>('loading');
  const [feedError, setFeedError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [action, setAction] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const requestVersionRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  const refresh = useCallback(async () => {
    const requestVersion = ++requestVersionRef.current;
    setFeedState((current) => current === 'ready' ? current : 'loading');
    setRefreshing(true);
    setFeedError('');
    try {
      const result = await loadNotifications(pageNumber);
      if (!mountedRef.current || requestVersion !== requestVersionRef.current) return;
      setFeed(result);
      setPageNumber(result.page);
      setFeedState('ready');
    } catch (cause) {
      if (!mountedRef.current || requestVersion !== requestVersionRef.current) return;
      if (cause instanceof NotificationRequestError && cause.status === 401) {
        setFeed(null);
        setFeedState('signed-out');
      } else {
        setFeedState((current) => current === 'ready' ? current : 'unavailable');
        setFeedError(cause instanceof NotificationRequestError ? cause.message : 'Could not load notifications. Try again.');
      }
    } finally {
      if (mountedRef.current && requestVersion === requestVersionRef.current) setRefreshing(false);
    }
  }, [pageNumber]);

  useEffect(() => {
    if (!pausePolling && document.visibilityState === 'visible') void refresh();
  }, [pausePolling, refresh]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const clearTimer = () => {
      if (timer !== null) clearTimeout(timer);
      timer = null;
    };
    const schedule = () => {
      clearTimer();
      if (pausePolling || document.visibilityState !== 'visible' || feedState === 'signed-out') return;
      timer = setTimeout(() => {
        if (!pausePolling && document.visibilityState === 'visible') void refresh();
        schedule();
      }, 30_000);
    };
    const onVisibilityChange = () => {
      if (!pausePolling && document.visibilityState === 'visible') void refresh();
      schedule();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    schedule();
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      clearTimer();
    };
  }, [feedState, pausePolling, refresh]);

  const markOne = useCallback(async (item: NotificationItem) => {
    if (action || item.readAt !== null) return;
    const previousUnreadCount = item.unreadCount;
    setAction(item.id);
    setFeedError('');
    setNotice('');
    const requestVersion = ++requestVersionRef.current;
    try {
      const updated = await markNotificationRead(item.id);
      if (!mountedRef.current) return;
      setFeed((current) => current ? {
        ...current,
        unreadCount: Math.max(0, current.unreadCount - Math.max(0, previousUnreadCount - updated.unreadCount)),
        items: current.items.map((entry) => entry.id === updated.id ? updated : entry),
      } : current);
      setNotice('Marked this notification as read.');
    } catch (cause) {
      if (!mountedRef.current) return;
      if (cause instanceof NotificationRequestError && cause.status === 401) setFeedState('signed-out');
      setFeedError(cause instanceof NotificationRequestError ? cause.message : 'Could not update this notification.');
    } finally {
      if (mountedRef.current) {
        if (requestVersion === requestVersionRef.current) setRefreshing(false);
        setAction(null);
      }
    }
  }, [action]);

  const markAll = useCallback(async () => {
    if (action || !feed || feed.unreadCount === 0) return;
    setAction('all');
    setFeedError('');
    setNotice('');
    const requestVersion = ++requestVersionRef.current;
    try {
      const updatedCount = await markAllNotificationsRead();
      if (!mountedRef.current) return;
      const readAt = new Date().toISOString();
      setFeed((current) => current ? {
        ...current,
        unreadCount: 0,
        items: current.items.map((item) => item.readAt === null ? { ...item, unreadCount: 0, readAt } : item),
      } : current);
      setNotice(notificationCountPluralRules.select(updatedCount) === 'one'
        ? 'Marked 1 notification as read.'
        : `Marked ${updatedCount} notifications as read.`);
    } catch (cause) {
      if (!mountedRef.current) return;
      if (cause instanceof NotificationRequestError && cause.status === 401) setFeedState('signed-out');
      setFeedError(cause instanceof NotificationRequestError ? cause.message : 'Could not mark notifications as read.');
    } finally {
      if (mountedRef.current) {
        if (requestVersion === requestVersionRef.current) setRefreshing(false);
        setAction(null);
      }
    }
  }, [action, feed]);

  const changePage = useCallback((nextPage: number) => {
    if (feed && Number.isSafeInteger(nextPage) && nextPage >= 1 && nextPage <= Math.min(feed.totalPages || 1, 100)) {
      setPageNumber(nextPage);
    }
  }, [feed]);

  return {
    pageNumber,
    feed,
    feedState,
    feedError,
    refreshing,
    action,
    notice,
    refresh,
    markOne,
    markAll,
    changePage,
  };
}
