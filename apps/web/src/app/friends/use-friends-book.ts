'use client';

import { useCallback, useEffect, useState } from 'react';
import { useToast } from '../ui/toast-provider';
import {
  FriendsRequestError,
  friendsRequest,
  readFriendBook,
  type Friend,
  type FriendBook,
  type FriendRequest,
} from './friends-client';

type FriendsLoadState = 'loading' | 'ready' | 'signed-out' | 'unavailable';
type FriendsMethod = 'POST' | 'DELETE';

export function useFriendsBook() {
  const [state, setState] = useState<FriendsLoadState>('loading');
  const [data, setData] = useState<FriendBook | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const showToast = useToast();

  const loadFriends = useCallback(async (showLoading = true, silent = false): Promise<boolean> => {
    if (showLoading) setState('loading');
    try {
      const result = await friendsRequest('/api/friends', 'GET');
      const book = readFriendBook(result);
      if (!book) throw new FriendsRequestError('The friends service returned an unexpected response.', 502);
      setData(book);
      setState('ready');
      return true;
    } catch (error) {
      if (silent) return false;
      if (error instanceof FriendsRequestError && error.status === 401) {
        setData(null);
        setState('signed-out');
        return false;
      }
      const failure = error instanceof FriendsRequestError ? error.message : 'Could not load friends. Try again.';
      if (!showLoading) {
        setMessage(failure);
        return false;
      }
      setData(null);
      setState('unavailable');
      setMessage(failure);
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

  const runAction = useCallback(async (
    key: string,
    path: string,
    method: FriendsMethod,
    success: string,
    body?: Record<string, string | null>,
  ): Promise<boolean> => {
    setBusy(key);
    setMessage('');
    try {
      await friendsRequest(path, method, body);
      if (!await loadFriends(false)) return false;
      showToast({ kind: 'success', title: success });
      return true;
    } catch (error) {
      if (error instanceof FriendsRequestError && error.status === 401) {
        setState('signed-out');
      }
      setMessage(error instanceof FriendsRequestError ? error.message : 'Could not complete that action. Try again.');
      return false;
    } finally {
      setBusy(null);
    }
  }, [loadFriends, showToast]);

  const runExclusive = useCallback(async <T,>(key: string, action: () => Promise<T>): Promise<T> => {
    setBusy(key);
    setMessage('');
    try {
      return await action();
    } finally {
      setBusy(null);
    }
  }, []);

  const sendRequest = useCallback((username: string) =>
    runAction('add', '/api/friends/requests', 'POST', 'Friend request sent.', { username }), [runAction]);
  const removeFriend = useCallback((friend: Friend) =>
    runAction(
      `remove:${friend.id}`,
      `/api/friends/${encodeURIComponent(friend.id)}`,
      'DELETE',
      `Removed @${friend.username}.`,
    ), [runAction]);
  const acceptRequest = useCallback((request: FriendRequest) =>
    runAction(
      `accept:${request.id}`,
      `/api/friends/requests/${encodeURIComponent(request.id)}/accept`,
      'POST',
      `You and @${request.user.username} are now friends.`,
    ), [runAction]);
  const declineRequest = useCallback((request: FriendRequest) =>
    runAction(
      `decline:${request.id}`,
      `/api/friends/requests/${encodeURIComponent(request.id)}`,
      'DELETE',
      'Friend request declined.',
    ), [runAction]);
  const cancelRequest = useCallback((request: FriendRequest) =>
    runAction(
      `cancel:${request.id}`,
      `/api/friends/requests/${encodeURIComponent(request.id)}`,
      'DELETE',
      `Request to @${request.user.username} cancelled.`,
    ), [runAction]);

  const removeUserFromBook = useCallback((userId: string) => {
    setData((current) => current ? {
      ...current,
      friends: current.friends.filter((friend) => friend.id !== userId),
      incomingRequests: current.incomingRequests.filter((request) => request.user.id !== userId),
      outgoingRequests: current.outgoingRequests.filter((request) => request.user.id !== userId),
    } : current);
  }, []);

  const markSignedOut = useCallback(() => setState('signed-out'), []);

  return {
    state,
    data,
    busy,
    message,
    setMessage,
    loadFriends,
    runAction,
    runExclusive,
    sendRequest,
    removeFriend,
    acceptRequest,
    declineRequest,
    cancelRequest,
    removeUserFromBook,
    markSignedOut,
  };
}
