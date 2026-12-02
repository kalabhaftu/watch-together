'use client';

import { useCallback, useEffect, useState } from 'react';
import { FriendsRequestError, friendsRequest, readFriendBook, type FriendBook } from './friends-client';

type FriendsLoadState = 'loading' | 'ready' | 'signed-out' | 'unavailable';

export function useFriendList() {
  const [state, setState] = useState<FriendsLoadState>('loading');
  const [data, setData] = useState<FriendBook | null>(null);
  const [error, setError] = useState('');

  const loadFriends = useCallback(async (showLoading = true, silent = false): Promise<boolean> => {
    if (showLoading) setState('loading');
    try {
      const result = await friendsRequest('/api/friends', 'GET');
      const book = readFriendBook(result);
      if (!book) throw new FriendsRequestError('The friends service returned an unexpected response.', 502);
      setData(book);
      setState('ready');
      setError('');
      return true;
    } catch (cause) {
      if (silent) return false;
      if (cause instanceof FriendsRequestError && cause.status === 401) {
        setData(null);
        setState('signed-out');
        return false;
      }
      const message = cause instanceof FriendsRequestError ? cause.message : 'Could not load friends. Try again.';
      setError(message);
      if (!showLoading) return false;
      setData(null);
      setState('unavailable');
      return false;
    }
  }, []);

  useEffect(() => { void loadFriends(); }, [loadFriends]);

  useEffect(() => {
    if (state !== 'ready') return;
    let inFlight = false;
    const refresh = async () => {
      if (inFlight || document.visibilityState !== 'visible') return;
      inFlight = true;
      try { await loadFriends(false, true); }
      finally { inFlight = false; }
    };
    const onVisibility = () => { if (document.visibilityState === 'visible') void refresh(); };
    const timer = window.setInterval(() => void refresh(), 60_000);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [loadFriends, state]);

  const removeUserFromBook = useCallback((userId: string) => {
    setData((current) => current ? {
      ...current,
      friends: current.friends.filter((friend) => friend.id !== userId),
      incomingRequests: current.incomingRequests.filter((request) => request.user.id !== userId),
      outgoingRequests: current.outgoingRequests.filter((request) => request.user.id !== userId),
    } : current);
  }, []);

  const markSignedOut = useCallback(() => {
    setData(null);
    setState('signed-out');
    setError('');
  }, []);

  return { state, data, error, loadFriends, removeUserFromBook, markSignedOut };
}
