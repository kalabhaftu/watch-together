import { invoke } from '@tauri-apps/api/core';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  isDesktopAcceptedFriendResponse,
  readDesktopFriendsBook,
  readDesktopSentFriendRequest,
  type DesktopFriend,
  type DesktopFriendRequest,
  type DesktopFriendsBook,
} from './desktop-friends-contracts';

type LoadState = 'loading' | 'ready' | 'signed-out' | 'unavailable';
const USERNAME_PATTERN = /^[a-z0-9_]{3,24}$/;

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

function dateLabel(value: string | null): string {
  if (!value) return 'Last seen is hidden';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'Last seen recently';
  return `Last seen ${new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)}`;
}

function requestDateLabel(value: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'Sent recently';
  return `Sent ${new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)}`;
}

function avatarLetter(displayName: string): string {
  return Array.from(displayName)[0]?.toUpperCase() ?? 'W';
}

export function DesktopFriends() {
  const [state, setState] = useState<LoadState>('loading');
  const [book, setBook] = useState<DesktopFriendsBook | null>(null);
  const [username, setUsername] = useState('');
  const [search, setSearch] = useState('');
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

  async function runAction(key: string, successMessage: string, operation: () => Promise<void>) {
    if (actionInFlightRef.current) return;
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
  }

  async function sendRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = username.trim().replace(/^@/, '').toLowerCase();
    if (!USERNAME_PATTERN.test(normalized)) {
      setError('Enter a username with 3 to 24 lowercase letters, numbers, or underscores.');
      setFeedback('');
      return;
    }
    await runAction('send', `Friend request sent to @${normalized}.`, async () => {
      const response: unknown = await invoke('desktop_send_friend_request', { username: normalized });
      const request = readDesktopSentFriendRequest(response);
      if (!request) throw new Error('The friends service returned an unexpected response.');
      setBook((current) => current ? {
        ...current,
        outgoingRequests: [request, ...current.outgoingRequests.filter((entry) => entry.id !== request.id)],
      } : current);
      setUsername('');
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
    if (!window.confirm(`Remove @${friend.username} from your friends?`)) return;
    await runAction(`remove:${friend.id}`, `Removed @${friend.username} from your friends.`, async () => {
      await invoke('desktop_remove_friend', { friendId: friend.id });
      setBook((current) => current ? {
        ...current,
        friends: current.friends.filter((entry) => entry.id !== friend.id),
      } : current);
    });
  }

  const visibleFriends = useMemo(() => {
    if (!book) return [];
    const normalized = search.trim().replace(/^@/, '').toLowerCase();
    return book.friends.filter((friend) => !normalized ||
      friend.username.includes(normalized) || friend.displayName.toLowerCase().includes(normalized));
  }, [book, search]);

  if (state === 'loading') {
    return <article className="desktop-friends-card" role="status" aria-live="polite"><p className="desktop-friends-state">Loading your friends and requests…</p></article>;
  }
  if (state === 'signed-out') {
    return (
      <article className="desktop-friends-card" role="status">
        <h2>Sign in to see your friends</h2>
        <p className="desktop-friends-state">Your friends and requests are private to your account. Sign out from Account and sign back in to continue.</p>
      </article>
    );
  }
  if (state === 'unavailable' || !book) {
    return (
      <article className="desktop-friends-card" role="status">
        <h2>Friends are unavailable</h2>
        <p className="desktop-friends-state">{error || 'The friends service could not load your account data.'}</p>
        <button className="secondary-button" type="button" onClick={() => void loadFriends(true)} disabled={refreshing}>Try again</button>
      </article>
    );
  }

  const onlineCount = book.friends.filter((friend) => friend.presence.status === 'online').length;
  const busy = busyAction !== null;

  return (
    <div className="desktop-friends">
      <article className="desktop-friends-card desktop-friends-add-card">
        <header className="desktop-friends-heading">
          <div><p className="eyebrow">Grow your circle</p><h2>Add a friend</h2></div>
          <button className="text-button" type="button" onClick={() => void loadFriends(false)} disabled={refreshing || busy}>
            {refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
        </header>
        <p className="desktop-friends-description">Enter the exact Watch username. Requests are private to your account.</p>
        <form className="desktop-friend-add-form" onSubmit={(event) => void sendRequest(event)}>
          <label htmlFor="desktop-friend-username">Username</label>
          <div className="desktop-friend-add-controls">
            <div className="desktop-friend-username-field"><span aria-hidden="true">@</span><input id="desktop-friend-username" autoComplete="off" maxLength={25} minLength={3} pattern="@?[A-Za-z0-9_]{3,24}" required value={username} onChange={(event) => setUsername(event.currentTarget.value)} placeholder="username" disabled={busy || book.outgoingRequests.length >= 100} /></div>
            <button className="primary-button" type="submit" disabled={busy || book.outgoingRequests.length >= 100}>{busyAction === 'send' ? 'Sending…' : 'Send request'}</button>
          </div>
          <span className="field-hint">3–24 letters, numbers, or underscores.</span>
          {book.outgoingRequests.length >= 100 ? <span className="field-hint">You have reached the pending request limit.</span> : null}
        </form>
      </article>

      {error ? <p className="desktop-friends-error" role="alert">{error}</p> : null}
      {feedback ? <p className="desktop-friends-feedback" role="status" aria-live="polite">{feedback}</p> : null}

      <section className="desktop-friends-card" aria-labelledby="desktop-friends-list-title">
        <header className="desktop-friends-heading">
          <div><p className="eyebrow">Your circle</p><h2 id="desktop-friends-list-title">Friends <span>{book.friends.length}</span></h2><p>{onlineCount} online</p></div>
        </header>
        {book.friends.length > 0 ? (
          <>
            <label className="desktop-friends-search" htmlFor="desktop-friend-search">Filter friends<input id="desktop-friend-search" type="search" value={search} onChange={(event) => setSearch(event.currentTarget.value)} placeholder="Name or @username" /></label>
            {visibleFriends.length ? (
              <ul className="desktop-friends-list">
                {visibleFriends.map((friend) => <FriendRow key={friend.id} friend={friend} busy={busy} actionLabel={busyAction === `remove:${friend.id}` ? 'Removing…' : 'Remove'} onRemove={() => void removeFriend(friend)} />)}
              </ul>
            ) : <p className="desktop-friends-empty">No friends match that filter.</p>}
          </>
        ) : <p className="desktop-friends-empty">Your friend list is empty. Send a request to get started.</p>}
      </section>

      <RequestSection
        title="Incoming requests"
        description="People who would like to add you."
        requests={book.incomingRequests}
        emptyMessage="No incoming requests right now."
        busy={busy}
        action={(request, kind) => kind === 'accept' && busyAction === `accept:${request.id}` ? 'Accepting…' : kind === 'remove' && busyAction === `decline:${request.id}` ? 'Declining…' : null}
        onAccept={(request) => void acceptRequest(request)}
        onRemove={(request) => void removeRequest(request, 'incoming')}
      />
      <RequestSection
        title="Sent requests"
        description="Requests waiting for a response."
        requests={book.outgoingRequests}
        emptyMessage="You have no pending requests."
        busy={busy}
        action={(request, kind) => kind === 'remove' && busyAction === `cancel:${request.id}` ? 'Cancelling…' : null}
        onRemove={(request) => void removeRequest(request, 'outgoing')}
      />
    </div>
  );
}

function FriendRow({ friend, busy, actionLabel, onRemove }: {
  friend: DesktopFriend;
  busy: boolean;
  actionLabel: string;
  onRemove(): void;
}) {
  return (
    <li className="desktop-friend-row">
      <span className="desktop-friend-avatar" aria-hidden="true">{avatarLetter(friend.displayName)}</span>
      <span className="desktop-friend-copy"><strong>{friend.displayName}</strong><span>@{friend.username}</span>{friend.statusText ? <small>{friend.statusText}</small> : null}</span>
      <span className={`desktop-friend-presence is-${friend.presence.status}`}>
        <span aria-hidden="true" />{friend.presence.status === 'online' ? 'Online' : 'Offline'}
        {friend.presence.status === 'offline' ? <small>{dateLabel(friend.presence.lastSeenAt)}</small> : null}
      </span>
      <button className="text-button desktop-friend-action" type="button" onClick={onRemove} disabled={busy} aria-label={`Remove @${friend.username} from your friends`}>{actionLabel}</button>
    </li>
  );
}

function RequestSection({
  title,
  description,
  requests,
  emptyMessage,
  busy,
  action,
  onAccept,
  onRemove,
}: {
  title: string;
  description: string;
  requests: DesktopFriendRequest[];
  emptyMessage: string;
  busy: boolean;
  action(request: DesktopFriendRequest, kind: 'accept' | 'remove'): string | null;
  onAccept?(request: DesktopFriendRequest): void;
  onRemove(request: DesktopFriendRequest): void;
}) {
  return (
    <section className="desktop-friends-card" aria-label={title}>
      <header className="desktop-friends-heading">
        <div><p className="eyebrow">Friend requests</p><h2>{title} <span>{requests.length}</span></h2><p>{description}</p></div>
      </header>
      {requests.length > 0 ? (
        <ul className="desktop-friends-list">
          {requests.map((request) => (
            <li className="desktop-friend-row" key={request.id}>
              <span className="desktop-friend-avatar" aria-hidden="true">{avatarLetter(request.user.displayName)}</span>
              <span className="desktop-friend-copy"><strong>{request.user.displayName}</strong><span>@{request.user.username}</span><small>{requestDateLabel(request.createdAt)}</small></span>
              <span className="desktop-friend-request-actions">
                {onAccept ? <button className="primary-button" type="button" onClick={() => onAccept(request)} disabled={busy}>{action(request, 'accept') ?? 'Accept'}</button> : null}
                <button className="secondary-button" type="button" onClick={() => onRemove(request)} disabled={busy}>{action(request, 'remove') ?? (onAccept ? 'Decline' : 'Cancel')}</button>
              </span>
            </li>
          ))}
        </ul>
      ) : <p className="desktop-friends-empty">{emptyMessage}</p>}
    </section>
  );
}
