'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { authRequest, readPublicUser } from '../../auth-client';
import type { RoomMember } from '../../room-contracts';
import {
  addRoomWatchlistItem,
  addWatchlistItemToQueue,
  loadRoomWatchlist,
  removeRoomWatchlistItem,
  updateRoomWatchlistTitle,
  type RoomWatchlistItem,
} from './watchlist-client';
import { RoomRequestError } from '../../room-request';
import { WatchlistRevalidationCache } from '../../watchlist-conditional';
import { useAutoDismiss } from './use-auto-dismiss';

export type RoomWatchlistLoadState = 'loading' | 'ready' | 'unavailable';

function errorText(error: unknown, fallback: string): string {
  return error instanceof RoomRequestError ? error.message : fallback;
}

export function useRoomWatchlist(roomId: string) {
  const [watchlistCache] = useState(() => new WatchlistRevalidationCache<RoomWatchlistItem>());
  const [state, setState] = useState<RoomWatchlistLoadState>('loading');
  const [items, setItems] = useState<RoomWatchlistItem[]>([]);
  const [userId, setUserId] = useState<string | null>(null);
  const [identityReady, setIdentityReady] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useAutoDismiss(error, () => setError(''), 8_000);
  useAutoDismiss(notice, () => setNotice(''), 8_000);
  const [refreshing, setRefreshing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [itemAction, setItemAction] = useState<string | null>(null);
  const inFlightRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const requestVersionRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  const refresh = useCallback(async (initial = false, silent = false): Promise<boolean> => {
    if (inFlightRef.current !== null) return false;
    const requestVersion = ++requestVersionRef.current;
    inFlightRef.current = requestVersion;
    if (initial) setState('loading');
    else setRefreshing(true);
    if (!silent) setError('');
    try {
      const nextItems = await loadRoomWatchlist(roomId, watchlistCache);
      if (!mountedRef.current || requestVersion !== requestVersionRef.current) return false;
      setItems(nextItems);
      setState('ready');
      setError('');
      return true;
    } catch (cause) {
      if (!mountedRef.current || requestVersion !== requestVersionRef.current) return false;
      if (cause instanceof RoomRequestError && [401, 403, 404].includes(cause.status)) {
        watchlistCache.clear();
        setItems([]);
        setState('unavailable');
      } else if (initial) setState('unavailable');
      if (!silent) setError(errorText(cause, 'Could not load the room watchlist. Try again.'));
      return false;
    } finally {
      if (inFlightRef.current === requestVersion) {
        inFlightRef.current = null;
        if (mountedRef.current) setRefreshing(false);
      }
    }
  }, [roomId, watchlistCache]);

  useEffect(() => {
    watchlistCache.clear();
    void refresh(true);
    const onViewerChange = () => {
      watchlistCache.clear();
      requestVersionRef.current++;
      inFlightRef.current = null;
      setItems([]);
      void refresh(true);
    };
    window.addEventListener('watch:viewer-change', onViewerChange);
    return () => {
      window.removeEventListener('watch:viewer-change', onViewerChange);
      watchlistCache.clear();
      requestVersionRef.current++;
      inFlightRef.current = null;
    };
  }, [refresh, watchlistCache]);

  useEffect(() => {
    let generation = 0;
    let disposed = false;
    const loadIdentity = () => {
      const current = ++generation;
      setUserId(null);
      setIdentityReady(false);
      void authRequest('me', 'GET')
        .then((result) => {
          const user = readPublicUser(result);
          if (!user) throw new Error('The account service returned an unexpected response.');
          if (!disposed && current === generation) setUserId(user.id);
        })
        .catch(() => {
          if (!disposed && current === generation) setUserId(null);
        })
        .finally(() => {
          if (!disposed && current === generation) setIdentityReady(true);
        });
    };
    loadIdentity();
    window.addEventListener('watch:viewer-change', loadIdentity);
    return () => {
      disposed = true;
      window.removeEventListener('watch:viewer-change', loadIdentity);
    };
  }, []);

  useEffect(() => {
    let disposed = false;
    const update = () => {
      if (!disposed && document.visibilityState === 'visible') void refresh(false, true);
    };
    const timer = window.setInterval(update, 45_000);
    document.addEventListener('visibilitychange', update);
    return () => {
      disposed = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, [refresh]);

  const setFormError = useCallback((message: string) => {
    setError(message);
    setNotice('');
  }, []);

  const addItem = useCallback(async (sourceUrl: string, title?: string): Promise<boolean> => {
    if (adding || items.length >= 100) return false;
    setAdding(true);
    watchlistCache.clear();
    requestVersionRef.current += 1;
    setError('');
    setNotice('');
    try {
      const item = await addRoomWatchlistItem(roomId, sourceUrl, title);
      if (!mountedRef.current) return false;
      setItems((current) => current.some((entry) => entry.id === item.id) ? current : [...current, item]);
      setNotice('Added to the room watchlist.');
      return true;
    } catch (cause) {
      if (mountedRef.current) setError(errorText(cause, 'Could not add this item. Try again.'));
      return false;
    } finally {
      if (mountedRef.current) setAdding(false);
    }
  }, [adding, items.length, roomId, watchlistCache]);

  const removeItem = useCallback(async (item: RoomWatchlistItem) => {
    if (itemAction) return;
    setItemAction(`remove:${item.id}`);
    watchlistCache.clear();
    requestVersionRef.current += 1;
    setError('');
    setNotice('');
    try {
      await removeRoomWatchlistItem(roomId, item.id);
      if (!mountedRef.current) return;
      setItems((current) => current.filter((entry) => entry.id !== item.id));
      setNotice('Removed from the room watchlist.');
    } catch (cause) {
      if (mountedRef.current) setError(errorText(cause, 'Could not remove this item. Try again.'));
    } finally {
      if (mountedRef.current) setItemAction(null);
    }
  }, [itemAction, roomId, watchlistCache]);

  const updateTitle = useCallback(async (item: RoomWatchlistItem, title: string): Promise<boolean> => {
    if (itemAction) return false;
    setItemAction(`title:${item.id}`);
    watchlistCache.clear();
    requestVersionRef.current += 1;
    setError('');
    setNotice('');
    try {
      const updated = await updateRoomWatchlistTitle(roomId, item.id, title);
      if (!mountedRef.current) return false;
      setItems((current) => current.map((entry) => entry.id === updated.id ? updated : entry));
      setNotice('Watchlist title updated.');
      return true;
    } catch (cause) {
      if (mountedRef.current) setError(errorText(cause, 'Could not confirm the update. Refresh before retrying.'));
      return false;
    } finally {
      if (mountedRef.current) setItemAction(null);
    }
  }, [itemAction, roomId, watchlistCache]);

  const addToQueue = useCallback(async (item: RoomWatchlistItem) => {
    if (itemAction) return;
    setItemAction(`queue:${item.id}`);
    setError('');
    setNotice('');
    try {
      await addWatchlistItemToQueue(roomId, item);
      if (mountedRef.current) {
        setNotice(`“${item.title}” was added to the playback queue. The room owner controls playback.`);
      }
    } catch (cause) {
      if (mountedRef.current) setError(errorText(cause, 'Could not add this item to the playback queue. Try again.'));
    } finally {
      if (mountedRef.current) setItemAction(null);
    }
  }, [itemAction, roomId]);

  return {
    state,
    items,
    userId,
    identityReady,
    error,
    notice,
    refreshing,
    adding,
    itemAction,
    refresh,
    setFormError,
    addItem,
    removeItem,
    updateTitle,
    addToQueue,
  };
}
