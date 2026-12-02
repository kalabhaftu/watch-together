import { useCallback, useEffect, useRef, useState } from 'react';
import type { FriendBook } from '../../../packages/contracts/friends';
import { desktopErrorMessage, isDesktopUnauthorized, listDesktopFriends } from './desktop-friends-client';

type LoadState = 'loading' | 'ready' | 'signed-out' | 'unavailable';
type ActionInFlightRef = { current: boolean };
type BookUpdate = (book: FriendBook) => FriendBook;

export function useDesktopFriendList(actionInFlightRef: ActionInFlightRef) {
  const [state, setState] = useState<LoadState>('loading');
  const [book, setBook] = useState<FriendBook | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const mountedRef = useRef(false);
  const listInFlightRef = useRef(false);
  const pendingLoadRef = useRef(false);
  const requestVersionRef = useRef(0);

  const loadFriends = useCallback(async (initial = false): Promise<boolean> => {
    if (listInFlightRef.current) {
      pendingLoadRef.current = true;
      return false;
    }
    listInFlightRef.current = true;
    const requestVersion = ++requestVersionRef.current;
    if (initial) setState('loading');
    else setRefreshing(true);
    setError('');
    try {
      const nextBook = await listDesktopFriends();
      if (!mountedRef.current || requestVersion !== requestVersionRef.current) return false;
      setBook(nextBook);
      setState('ready');
      return true;
    } catch (cause) {
      if (!mountedRef.current || requestVersion !== requestVersionRef.current) return false;
      if (isDesktopUnauthorized(cause)) {
        setBook(null);
        setState('signed-out');
      } else {
        setState((current) => current === 'ready' ? current : 'unavailable');
      }
      setError(desktopErrorMessage(cause));
      return false;
    } finally {
      listInFlightRef.current = false;
      if (mountedRef.current && requestVersion === requestVersionRef.current) setRefreshing(false);
      if (mountedRef.current && pendingLoadRef.current) {
        pendingLoadRef.current = false;
        void loadFriends(false);
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void loadFriends(true);
    return () => {
      mountedRef.current = false;
      requestVersionRef.current += 1;
    };
  }, [loadFriends]);

  useEffect(() => {
    if (state !== 'ready') return;
    const refresh = () => {
      if (document.visibilityState !== 'visible' || actionInFlightRef.current) return;
      void loadFriends(false);
    };
    const onVisibility = () => { if (document.visibilityState === 'visible') refresh(); };
    const timer = window.setInterval(refresh, 60_000);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [actionInFlightRef, loadFriends, state]);

  const applyBookUpdate = useCallback((update: BookUpdate) => {
    if (mountedRef.current) setBook((current) => current ? update(current) : current);
  }, []);

  const markSignedOut = useCallback(() => {
    setBook(null);
    setState('signed-out');
    setError('');
  }, []);

  return { state, book, refreshing, error, loadFriends, applyBookUpdate, markSignedOut };
}
