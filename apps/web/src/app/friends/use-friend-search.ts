'use client';

import { useCallback, useRef, useState } from 'react';
import {
  FriendsRequestError,
  friendsRequest,
  readFriendSearchResponse,
  type FriendSearchUser,
} from './friends-client';

type FriendSearchState = 'idle' | 'searching' | 'found' | 'not-found' | 'unavailable';

export function useFriendSearch(onUnauthorized?: () => void) {
  const [state, setState] = useState<FriendSearchState>('idle');
  const [user, setUser] = useState<FriendSearchUser | null>(null);
  const [message, setMessage] = useState('');
  const requestVersion = useRef(0);

  const clear = useCallback(() => {
    requestVersion.current += 1;
    setState('idle');
    setUser(null);
    setMessage('');
  }, []);

  const search = useCallback(async (username: string): Promise<boolean> => {
    const version = ++requestVersion.current;
    setState('searching');
    setUser(null);
    setMessage('');
    try {
      const payload = await friendsRequest(`/api/friends/search?q=${encodeURIComponent(username)}`, 'GET');
      const result = readFriendSearchResponse(payload);
      if (!result) throw new FriendsRequestError('The friends service returned an unexpected response.', 502);
      if (version !== requestVersion.current) return false;
      const match = result.users[0] ?? null;
      setUser(match);
      setState(match ? 'found' : 'not-found');
      return match !== null;
    } catch (error) {
      if (version !== requestVersion.current) return false;
      if (error instanceof FriendsRequestError && error.status === 401) onUnauthorized?.();
      setState('unavailable');
      setMessage(error instanceof FriendsRequestError ? error.message : 'Could not search for that account. Try again.');
      return false;
    }
  }, [onUnauthorized]);

  return { state, user, message, search, clear };
}
