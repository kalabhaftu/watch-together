import { useCallback, useEffect, useRef, useState } from 'react';
import {
  normalizeFriendSearchQuery,
  type Friend,
  type FriendBook,
  type FriendRequest,
} from '../../../packages/contracts/friends';
import {
  acceptDesktopFriendRequest,
  desktopErrorMessage,
  isDesktopUnauthorized,
  removeDesktopFriend,
  removeDesktopFriendRequest,
  sendDesktopFriendRequest,
} from './desktop-friends-client';
import { useDesktopToast } from './DesktopToastProvider';

type ActionInFlightRef = { current: boolean };

export function useDesktopFriendActions({
  actionInFlightRef,
  applyBookUpdate,
  loadFriends,
  markSignedOut,
}: {
  actionInFlightRef: ActionInFlightRef;
  applyBookUpdate(update: (book: FriendBook) => FriendBook): void;
  loadFriends(initial?: boolean): Promise<boolean>;
  markSignedOut(): void;
}) {
  const showToast = useDesktopToast();
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const mountedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  const runAction = useCallback(async (
    key: string,
    successMessage: string,
    operation: () => Promise<void>,
  ): Promise<boolean> => {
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
        showToast({ kind: 'success', title: successMessage });
        succeeded = true;
      }
    } catch (cause) {
      if (mountedRef.current) {
        if (isDesktopUnauthorized(cause)) markSignedOut();
        const message = desktopErrorMessage(cause);
        setError(message);
        showToast({ kind: 'error', title: 'Friend action failed', description: message });
      }
    } finally {
      actionInFlightRef.current = false;
      if (mountedRef.current) setBusyAction(null);
      if (succeeded && mountedRef.current) void loadFriends(false);
    }
    return succeeded;
  }, [actionInFlightRef, loadFriends, markSignedOut, showToast]);

  const clearError = useCallback(() => setError(''), []);

  const sendRequest = useCallback(async (username: string): Promise<boolean> => {
    const normalized = normalizeFriendSearchQuery(username);
    if (!normalized) {
      const message = 'Enter a username with 3 to 24 lowercase letters, numbers, or underscores.';
      setError(message);
      showToast({ kind: 'error', title: 'Invalid username', description: message });
      setFeedback('');
      return false;
    }
    return runAction('send', `Friend request sent to @${normalized}.`, async () => {
      const request = await sendDesktopFriendRequest(normalized);
      applyBookUpdate((current) => ({
        ...current,
        outgoingRequests: [request, ...current.outgoingRequests.filter((entry) => entry.id !== request.id)],
      }));
    });
  }, [applyBookUpdate, runAction, showToast]);

  const acceptRequest = useCallback(async (request: FriendRequest) => {
    await runAction(`accept:${request.id}`, `You and @${request.user.username} are now friends.`, async () => {
      await acceptDesktopFriendRequest(request.id);
      applyBookUpdate((current) => ({
        ...current,
        incomingRequests: current.incomingRequests.filter((entry) => entry.id !== request.id),
      }));
    });
  }, [applyBookUpdate, runAction]);

  const removeRequest = useCallback(async (request: FriendRequest, mode: 'incoming' | 'outgoing') => {
    const key = mode === 'incoming' ? `decline:${request.id}` : `cancel:${request.id}`;
    const success = mode === 'incoming' ? 'Friend request declined.' : `Request to @${request.user.username} cancelled.`;
    await runAction(key, success, async () => {
      await removeDesktopFriendRequest(request.id);
      applyBookUpdate((current) => ({
        ...current,
        incomingRequests: mode === 'incoming'
          ? current.incomingRequests.filter((entry) => entry.id !== request.id)
          : current.incomingRequests,
        outgoingRequests: mode === 'outgoing'
          ? current.outgoingRequests.filter((entry) => entry.id !== request.id)
          : current.outgoingRequests,
      }));
    });
  }, [applyBookUpdate, runAction]);

  const removeFriend = useCallback(async (friend: Friend) => {
    await runAction(`remove:${friend.id}`, `Removed @${friend.username} from your friends.`, async () => {
      await removeDesktopFriend(friend.id);
      applyBookUpdate((current) => ({
        ...current,
        friends: current.friends.filter((entry) => entry.id !== friend.id),
      }));
    });
  }, [applyBookUpdate, runAction]);

  return { busyAction, error, feedback, clearError, sendRequest, acceptRequest, removeRequest, removeFriend };
}
