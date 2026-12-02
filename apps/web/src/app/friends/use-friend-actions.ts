'use client';

import { useCallback, useRef, useState } from 'react';
import { useToast } from '../ui/toast-provider';
import { FriendsRequestError, friendsRequest, type Friend, type FriendRequest } from './friends-client';

type LoadFriends = (showLoading?: boolean, silent?: boolean) => Promise<boolean>;
type FriendsMethod = 'POST' | 'DELETE';

export function useFriendActions({ loadFriends, markSignedOut }: {
  loadFriends: LoadFriends;
  markSignedOut(): void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const actionInFlight = useRef(false);
  const showToast = useToast();

  const runAction = useCallback(async (
    key: string,
    path: string,
    method: FriendsMethod,
    success: string,
    body?: Record<string, string | null>,
  ): Promise<boolean> => {
    if (actionInFlight.current) return false;
    actionInFlight.current = true;
    setBusy(key);
    setMessage('');
    try {
      await friendsRequest(path, method, body);
      if (!await loadFriends(false)) return false;
      showToast({ kind: 'success', title: success });
      return true;
    } catch (cause) {
      if (cause instanceof FriendsRequestError && cause.status === 401) markSignedOut();
      setMessage(cause instanceof FriendsRequestError ? cause.message : 'Could not complete that action. Try again.');
      return false;
    } finally {
      actionInFlight.current = false;
      setBusy(null);
    }
  }, [loadFriends, markSignedOut, showToast]);

  const runExclusive = useCallback(async <T,>(key: string, action: () => Promise<T>): Promise<T | undefined> => {
    if (actionInFlight.current) return undefined;
    actionInFlight.current = true;
    setBusy(key);
    setMessage('');
    try {
      return await action();
    } finally {
      actionInFlight.current = false;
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

  return { busy, message, setMessage, runExclusive, sendRequest, removeFriend, acceptRequest, declineRequest, cancelRequest };
}
