import { useCallback, useEffect, useRef, useState } from 'react';
import type { Friend } from '../../../packages/contracts/friends';
import { desktopErrorMessage, isDesktopUnauthorized, listDesktopFriends } from './desktop-friends-client';

type LoadState = 'loading' | 'ready' | 'signed-out' | 'unavailable';

export function DesktopHomeOnlineFriends({ onOpenFriends }: { onOpenFriends(): void }) {
  const [state, setState] = useState<LoadState>('loading');
  const [friends, setFriends] = useState<Friend[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const mountedRef = useRef(false);
  const requestVersionRef = useRef(0);

  const loadFriends = useCallback(async (initial = false) => {
    const requestVersion = ++requestVersionRef.current;
    if (initial) setState('loading');
    else setRefreshing(true);
    setError('');
    try {
      const book = await listDesktopFriends();
      if (mountedRef.current && requestVersion === requestVersionRef.current) {
        setFriends(book.friends.filter((friend) => friend.presence.status === 'online'));
        setState('ready');
      }
    } catch (cause) {
      if (!mountedRef.current || requestVersion !== requestVersionRef.current) return;
      setFriends([]);
      setState(isDesktopUnauthorized(cause) ? 'signed-out' : 'unavailable');
      setError(isDesktopUnauthorized(cause)
        ? 'Your sign-in has expired. Sign out from Account and sign back in to continue.'
        : desktopErrorMessage(cause));
    } finally {
      if (mountedRef.current && requestVersion === requestVersionRef.current) setRefreshing(false);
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

  return (
    <article className="desktop-home-online-friends desktop-friends-card" aria-labelledby="desktop-home-online-friends-title">
      <header className="desktop-friends-heading">
        <div>
          <p className="eyebrow">Your social circle</p>
          <h2 id="desktop-home-online-friends-title">Online friends <span>{state === 'ready' ? friends.length : '—'}</span></h2>
        </div>
        <div className="desktop-history-heading-actions">
          <button className="text-button" type="button" onClick={() => void loadFriends()} disabled={refreshing || state === 'loading'}>
            {refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
          <button className="text-button" type="button" onClick={onOpenFriends}>Open friends</button>
        </div>
      </header>

      {state === 'loading' ? <p className="desktop-friends-state" role="status">Checking who is online…</p> : null}
      {state === 'signed-out' || state === 'unavailable' ? (
        <div>
          <p className="desktop-friends-error" role="status">{error || 'Online friends are unavailable.'}</p>
          <button className="secondary-button" type="button" onClick={() => void loadFriends(true)} disabled={refreshing}>Try again</button>
        </div>
      ) : null}
      {state === 'ready' ? friends.length ? (
        <ul className="desktop-friends-list" aria-label="Friends online">
          {friends.slice(0, 4).map((friend) => (
            <li className="desktop-friend-row" key={friend.id}>
              <span className="desktop-friend-avatar" aria-hidden="true">{Array.from(friend.displayName)[0]?.toUpperCase() ?? 'W'}</span>
              <span className="desktop-friend-copy"><strong>{friend.displayName}</strong><span>@{friend.username}</span></span>
              <span className="desktop-friend-presence is-online"><span aria-hidden="true" />Online</span>
            </li>
          ))}
        </ul>
      ) : <p className="desktop-friends-empty">No friends are online right now.</p> : null}
    </article>
  );
}
