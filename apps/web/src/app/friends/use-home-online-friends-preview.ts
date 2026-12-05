'use client';

import { useEffect, useState } from 'react';
import { friendsRequest, FriendsRequestError, readFriendBook, type Friend } from './friends-client';

type PreviewState = 'loading' | 'ready' | 'signed-out' | 'unavailable';

export function useHomeOnlineFriendsPreview() {
  const [state, setState] = useState<PreviewState>('loading');
  const [friends, setFriends] = useState<Friend[]>([]);

  useEffect(() => {
    let active = true;
    let requestVersion = 0;

    const refresh = async () => {
      if (!active || document.visibilityState !== 'visible') return;
      const currentRequest = ++requestVersion;
      setFriends([]);
      setState('loading');

      try {
        const book = readFriendBook(await friendsRequest('/api/friends', 'GET'));
        if (!book) throw new Error('The friends service returned an unexpected response.');
        if (!active || currentRequest !== requestVersion) return;
        setFriends(book.friends.filter((friend) => friend.presence.status === 'online').slice(0, 4));
        setState('ready');
      } catch (cause) {
        if (!active || currentRequest !== requestVersion) return;
        setFriends([]);
        setState(cause instanceof FriendsRequestError && cause.status === 401 ? 'signed-out' : 'unavailable');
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

  return { state, friends };
}
