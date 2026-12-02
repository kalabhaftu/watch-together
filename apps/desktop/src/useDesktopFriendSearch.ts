import { invoke } from '@tauri-apps/api/core';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  normalizeFriendSearchQuery,
  readFriendSearchResponse,
  type FriendSearchUser,
} from '../../../packages/contracts/friends';

type SearchState = 'idle' | 'searching' | 'found' | 'not-found' | 'unavailable';

function isUnauthorized(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const value = error as Record<string, unknown>;
  return value.status === 401 || value.code === 'unauthorized';
}

function readableError(error: unknown): string {
  if (typeof error === 'string' && error.length > 0) return error;
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') return error.message;
  return 'The friends service could not search that username. Try again.';
}

export function useDesktopFriendSearch(onUnauthorized?: () => void) {
  const [username, setUsername] = useState('');
  const [state, setState] = useState<SearchState>('idle');
  const [user, setUser] = useState<FriendSearchUser | null>(null);
  const [error, setError] = useState('');
  const requestVersion = useRef(0);

  useEffect(() => () => { requestVersion.current += 1; }, []);

  const clear = useCallback(() => {
    requestVersion.current += 1;
    setUsername('');
    setState('idle');
    setUser(null);
    setError('');
  }, []);

  const updateUsername = useCallback((value: string) => {
    requestVersion.current += 1;
    setUsername(value);
    setState('idle');
    setUser(null);
    setError('');
  }, []);

  const search = useCallback(async (): Promise<boolean> => {
    const normalized = normalizeFriendSearchQuery(username);
    if (!normalized) {
      setState('idle');
      setUser(null);
      setError('Enter an exact username with 3 to 24 letters, numbers, or underscores.');
      return false;
    }

    const version = ++requestVersion.current;
    setState('searching');
    setUser(null);
    setError('');
    try {
      const response: unknown = await invoke('desktop_search_friends', { username: normalized });
      const result = readFriendSearchResponse(response);
      if (!result) throw new Error('The friends service returned an unexpected response.');
      if (version !== requestVersion.current) return false;
      const match = result.users[0] ?? null;
      setUser(match);
      setState(match ? 'found' : 'not-found');
      return match !== null;
    } catch (cause) {
      if (version !== requestVersion.current) return false;
      if (isUnauthorized(cause)) onUnauthorized?.();
      setState('unavailable');
      setError(readableError(cause));
      return false;
    }
  }, [onUnauthorized, username]);

  return { username, setUsername: updateUsername, state, user, error, search, clear };
}
