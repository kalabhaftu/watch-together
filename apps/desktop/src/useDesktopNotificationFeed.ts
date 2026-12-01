import { invoke } from '@tauri-apps/api/core';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  readDesktopNotificationPage,
  readDesktopNotificationReadAllResponse,
  readDesktopNotificationResponse,
  type DesktopNotificationItem,
  type DesktopNotificationPage,
} from './desktop-notification-contracts';

type LoadState = 'loading' | 'ready' | 'signed-out' | 'unavailable';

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
  return 'The notifications service could not complete the request. Try again.';
}

export function useDesktopNotificationFeed() {
  const [state, setState] = useState<LoadState>('loading');
  const [pageNumber, setPageNumber] = useState(1);
  const [feed, setFeed] = useState<DesktopNotificationPage | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [action, setAction] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const mountedRef = useRef(false);
  const listInFlightRef = useRef(false);
  const pendingLoadRef = useRef(false);
  const pageRef = useRef(1);
  const lastRequestedPageRef = useRef(1);
  const requestVersionRef = useRef(0);
  const actionRef = useRef(false);

  const loadNotifications = useCallback(async (initial = false) => {
    if (listInFlightRef.current || actionRef.current) {
      pendingLoadRef.current = true;
      return false;
    }
    listInFlightRef.current = true;
    const requestVersion = ++requestVersionRef.current;
    const requestedPage = pageRef.current;
    if (initial) setState('loading');
    else setRefreshing(true);
    setError('');
    try {
      const response: unknown = await invoke('desktop_list_notifications', { page: requestedPage });
      const nextPage = readDesktopNotificationPage(response);
      if (!nextPage) throw new Error('The notifications service returned an unexpected response.');
      if (!mountedRef.current || requestVersion !== requestVersionRef.current) return false;
      setFeed(nextPage);
      pageRef.current = nextPage.page;
      setPageNumber(nextPage.page);
      setState('ready');
      return true;
    } catch (cause) {
      if (!mountedRef.current || requestVersion !== requestVersionRef.current) return false;
      if (isUnauthorized(cause)) {
        setFeed(null);
        setState('signed-out');
      } else {
        setState((current) => current === 'ready' ? current : 'unavailable');
      }
      setError(readableError(cause));
      return false;
    } finally {
      listInFlightRef.current = false;
      if (mountedRef.current && requestVersion === requestVersionRef.current) setRefreshing(false);
      if (mountedRef.current && pendingLoadRef.current) {
        pendingLoadRef.current = false;
        void loadNotifications(false);
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    if (document.visibilityState === 'visible') void loadNotifications(true);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void loadNotifications(false);
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      mountedRef.current = false;
      requestVersionRef.current += 1;
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [loadNotifications]);

  useEffect(() => {
    if (state !== 'ready') return;
    const refresh = () => {
      if (document.visibilityState === 'visible' && !actionRef.current) void loadNotifications(false);
    };
    const timer = window.setInterval(refresh, 30_000);
    return () => window.clearInterval(timer);
  }, [loadNotifications, state]);

  useEffect(() => {
    if (pageNumber !== lastRequestedPageRef.current) {
      lastRequestedPageRef.current = pageNumber;
      pageRef.current = pageNumber;
      void loadNotifications(true);
    }
  }, [loadNotifications, pageNumber]);

  const markOne = useCallback(async (item: DesktopNotificationItem) => {
    if (actionRef.current || item.readAt !== null) return;
    actionRef.current = true;
    requestVersionRef.current += 1;
    if (listInFlightRef.current) pendingLoadRef.current = true;
    setAction(item.id);
    setError('');
    setFeedback('');
    const previousUnreadCount = item.unreadCount;
    try {
      const response: unknown = await invoke('desktop_mark_notification_read', { notificationId: item.id });
      const result = readDesktopNotificationResponse(response);
      if (!result) throw new Error('The notifications service returned an unexpected response.');
      if (!mountedRef.current) return;
      setFeed((current) => current ? {
        ...current,
        unreadCount: Math.max(0, current.unreadCount - Math.max(0, previousUnreadCount - result.notification.unreadCount)),
        items: current.items.map((entry) => entry.id === item.id ? result.notification : entry),
      } : current);
      setFeedback('Marked this notification as read.');
    } catch (cause) {
      if (!mountedRef.current) return;
      if (isUnauthorized(cause)) setState('signed-out');
      setError(readableError(cause));
    } finally {
      actionRef.current = false;
      if (mountedRef.current) {
        setAction(null);
        if (pendingLoadRef.current) {
          pendingLoadRef.current = false;
          void loadNotifications(false);
        }
      }
    }
  }, [loadNotifications]);

  const markAll = useCallback(async () => {
    if (actionRef.current || !feed || feed.unreadCount === 0) return;
    actionRef.current = true;
    requestVersionRef.current += 1;
    if (listInFlightRef.current) pendingLoadRef.current = true;
    setAction('all');
    setError('');
    setFeedback('');
    try {
      const response: unknown = await invoke('desktop_mark_all_notifications_read');
      const result = readDesktopNotificationReadAllResponse(response);
      if (!result) throw new Error('The notifications service returned an unexpected response.');
      if (!mountedRef.current) return;
      const readAt = new Date().toISOString();
      setFeed((current) => current ? {
        ...current,
        unreadCount: 0,
        items: current.items.map((item) => item.readAt === null ? { ...item, unreadCount: 0, readAt } : item),
      } : current);
      setFeedback(result.updatedCount === 1 ? 'Marked 1 notification as read.' : `Marked ${result.updatedCount} notifications as read.`);
    } catch (cause) {
      if (!mountedRef.current) return;
      if (isUnauthorized(cause)) setState('signed-out');
      setError(readableError(cause));
    } finally {
      actionRef.current = false;
      if (mountedRef.current) {
        setAction(null);
        if (pendingLoadRef.current) {
          pendingLoadRef.current = false;
          void loadNotifications(false);
        }
      }
    }
  }, [feed, loadNotifications]);

  const goToPage = useCallback((nextPage: number) => {
    const maxPage = Math.min(feed?.totalPages || 1, 100);
    if (Number.isSafeInteger(nextPage) && nextPage >= 1 && nextPage <= maxPage && nextPage !== pageRef.current) {
      pageRef.current = nextPage;
      setPageNumber(nextPage);
    }
  }, [feed]);

  return {
    state,
    pageNumber,
    feed,
    refreshing,
    action,
    error,
    feedback,
    loadNotifications,
    markOne,
    markAll,
    goToPage,
  };
}
