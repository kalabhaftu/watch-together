import { invoke } from '@tauri-apps/api/core';
import { useCallback, useEffect, useRef, useState } from 'react';
import { normalizeFriendSearchQuery } from '../../../packages/contracts/friends';
import {
  isDesktopAcceptedFriendResponse,
  readDesktopFriendsBook,
  readDesktopSentFriendRequest,
  type DesktopFriend,
  type DesktopFriendRequest,
  type DesktopFriendsBook,
} from './desktop-friends-contracts';

type LoadState = 'loading' | 'ready' | 'signed-out' | 'unavailable';

function isUnauthorized(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const value = error as Record<string, unknown>;
  return value.status === 401 || value.code === 'unauthorized';
}

function readableError(error: unknown): string {
  if (typeof error === 'string') return error;
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') return error.message;
  return 'The friends service could not complete the request. Try again.';
}

export function useDesktopFriends() {
  const [state, setState] = useState<LoadState>('loading');
  const [book, setBook] = useState<DesktopFriendsBook | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const mountedRef = useRef(false);
  const listInFlightRef = useRef(false);
  const actionInFlightRef = useRef(false);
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
      const response: unknown = await invoke('desktop_list_friends');
      const nextBook = readDesktopFriendsBook(response);
      if (!nextBook) throw new Error('The friends service returned an unexpected response.');
      if (!mountedRef.current || requestVersion !== requestVersionRef.current) return false;
      setBook(nextBook);
      setState('ready');
      return true;
    } catch (cause) {
      if (!mountedRef.current || requestVersion !== requestVersionRef.current) return false;
      if (isUnauthorized(cause)) {
        setBook(null);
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
  }, [loadFriends, state]);

  async function runAction(key: string, successMessage: string, operation: () => Promise<void>): Promise<boolean> {
    if (actionInFlightRef.current) return false;
    actionInFlightRef.current = true;
    setBusyAction(key);
    setError('');
    setFeedback('');
    let succeeded = false;
    try {
      await operation();
      if (mountedRef.current) {
        setFeedback(successMessage);
        succeeded = true;
      }
    } catch (cause) {
      if (mountedRef.current) {
        if (isUnauthorized(cause)) {
          setBook(null);
          setState('signed-out');
        }
        setError(readableError(cause));
      }
    } finally {
      actionInFlightRef.current = false;
      if (mountedRef.current) {
        setBusyAction(null);
        if (succeeded) void loadFriends(false);
      }
    }
    return succeeded;
  }

  async function sendRequest(username: string): Promise<boolean> {
    const normalized = normalizeFriendSearchQuery(username);
    if (!normalized) {
      setError('Enter a username with 3 to 24 lowercase letters, numbers, or underscores.');
      setFeedback('');
      return false;
    }
    return runAction('send', `Friend request sent to @${normalized}.`, async () => {
      const response: unknown = await invoke('desktop_send_friend_request', { username: normalized });
      const request = readDesktopSentFriendRequest(response);
      if (!request) throw new Error('The friends service returned an unexpected response.');
      setBook((current) => current ? {
        ...current,
        outgoingRequests: [request, ...current.outgoingRequests.filter((entry) => entry.id !== request.id)],
      } : current);
    });
  }

  async function acceptRequest(request: DesktopFriendRequest) {
    await runAction(`accept:${request.id}`, `You and @${request.user.username} are now friends.`, async () => {
      const response: unknown = await invoke('desktop_accept_friend_request', { requestId: request.id });
      if (!isDesktopAcceptedFriendResponse(response)) throw new Error('The friends service returned an unexpected response.');
      setBook((current) => current ? {
        ...current,
        incomingRequests: current.incomingRequests.filter((entry) => entry.id !== request.id),
      } : current);
    });
  }

  async function removeRequest(request: DesktopFriendRequest, mode: 'incoming' | 'outgoing') {
    const key = mode === 'incoming' ? `decline:${request.id}` : `cancel:${request.id}`;
    const success = mode === 'incoming' ? 'Friend request declined.' : `Request to @${request.user.username} cancelled.`;
    await runAction(key, success, async () => {
      await invoke('desktop_remove_friend_request', { requestId: request.id });
      setBook((current) => current ? {
        ...current,
        incomingRequests: mode === 'incoming' ? current.incomingRequests.filter((entry) => entry.id !== request.id) : current.incomingRequests,
        outgoingRequests: mode === 'outgoing' ? current.outgoingRequests.filter((entry) => entry.id !== request.id) : current.outgoingRequests,
      } : current);
    });
  }

  async function removeFriend(friend: DesktopFriend) {
    await runAction(`remove:${friend.id}`, `Removed @${friend.username} from your friends.`, async () => {
      await invoke('desktop_remove_friend', { friendId: friend.id });
      setBook((current) => current ? {
        ...current,
        friends: current.friends.filter((entry) => entry.id !== friend.id),
      } : current);
    });
  }

  const markSignedOut = useCallback(() => {
    setBook(null);
    setState('signed-out');
    setError('');
    setFeedback('');
  }, []);

  return {
    state,
    book,
    refreshing,
    busyAction,
    error,
    feedback,
    loadFriends,
    sendRequest,
    acceptRequest,
    removeRequest,
    removeFriend,
    markSignedOut,
  };
}
