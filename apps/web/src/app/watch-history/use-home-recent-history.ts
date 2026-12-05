'use client';

import { useEffect, useState } from 'react';
import { loadWatchHistory, WatchHistoryError, type WatchHistoryItem } from './watch-history-client';

type HomeRecentHistoryState = 'loading' | 'ready' | 'signed-out' | 'unavailable';

export function useHomeRecentHistory() {
  const [state, setState] = useState<HomeRecentHistoryState>('loading');
  const [items, setItems] = useState<WatchHistoryItem[]>([]);

  useEffect(() => {
    let active = true;
    let requestVersion = 0;
    const refresh = async () => {
      if (!active || document.visibilityState !== 'visible') return;
      const currentRequest = ++requestVersion;
      setItems([]);
      setState('loading');
      try {
        const history = await loadWatchHistory();
        if (!active || currentRequest !== requestVersion) return;
        setItems(history.slice(0, 3));
        setState('ready');
      } catch (cause) {
        if (!active || currentRequest !== requestVersion) return;
        setItems([]);
        setState(cause instanceof WatchHistoryError && cause.status === 401 ? 'signed-out' : 'unavailable');
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    const onPageShow = () => { void refresh(); };

    void refresh();
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pageshow', onPageShow);

    return () => {
      active = false;
      requestVersion += 1;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, []);

  return { state, items };
}
