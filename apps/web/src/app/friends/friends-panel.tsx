'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { BlockedAccountsSection } from '../blocks/blocked-accounts-section';
import { useBlockedAccounts } from '../blocks/use-blocked-accounts';
import { useToast } from '../ui/toast-provider';
import { FriendsRequestError, friendsRequest, readFriendBook, type Friend, type FriendBook, type FriendRequest } from './friends-client';

type LoadState = 'loading' | 'ready' | 'signed-out' | 'unavailable';

const USERNAME_PATTERN = /^[a-z0-9_]{3,24}$/;

export function FriendsPanel() {
  const [state, setState] = useState<LoadState>('loading');
  const [data, setData] = useState<FriendBook | null>(null);
  const [username, setUsername] = useState('');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const showToast = useToast();
  const markSignedOut = useCallback(() => setState('signed-out'), []);
  const {
    users: blockedUsers,
    loaded: blocksLoaded,
    error: blocksError,
    mutatingUserId: unblockingUserId,
    loadBlockedUsers,
    blockAccount,
    unblockAccount,
  } = useBlockedAccounts({ enabled: state === 'ready', onSignedOut: markSignedOut });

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

  const visibleFriends = useMemo(() => {
    if (!data) return [];
    const normalized = search.trim().replace(/^@/, '').toLowerCase();
    return data.friends.filter((friend) => !normalized ||
      friend.username.includes(normalized) || friend.displayName.toLowerCase().includes(normalized));
  }, [data, search]);

  async function runAction(key: string, path: string, method: 'POST' | 'DELETE', success: string, body?: Record<string, string | null>): Promise<boolean> {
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
  }

  async function addFriend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = username.trim().replace(/^@/, '').toLowerCase();
    if (!USERNAME_PATTERN.test(normalized)) {
      setMessage('Enter a username with 3 to 24 lowercase letters, numbers, or underscores.');
      return;
    }
    const succeeded = await runAction('add', '/api/friends/requests', 'POST', 'Friend request sent.', { username: normalized });
    if (succeeded) setUsername('');
  }

  async function blockUser(userId: string, targetUsername: string) {
    const key = `block:${userId}`;
    setBusy(key);
    setMessage('');
    try {
      const result = await blockAccount(userId);
      if (!result.ok) {
        setMessage(result.message);
        return;
      }
      setData((current) => current ? {
        ...current,
        friends: current.friends.filter((friend) => friend.id !== userId),
        incomingRequests: current.incomingRequests.filter((request) => request.user.id !== userId),
        outgoingRequests: current.outgoingRequests.filter((request) => request.user.id !== userId),
      } : current);
      showToast({
        kind: 'success',
        title: `Blocked @${targetUsername}`,
        description: 'Friend links and pending requests were removed. Shared room access may still be available.',
      });
      void Promise.all([loadFriends(false, true), loadBlockedUsers(true)]);
    } finally {
      setBusy(null);
    }
  }

  async function unblockUser(userId: string, targetUsername: string) {
    const key = `unblock:${userId}`;
    setBusy(key);
    setMessage('');
    try {
      const result = await unblockAccount(userId);
      if (!result.ok) {
        setMessage(result.message);
        return;
      }
      showToast({ kind: 'success', title: `Unblocked @${targetUsername}`, description: 'This does not send a friend request.' });
    } finally {
      setBusy(null);
    }
  }

  if (state === 'loading') return <p className="auth-status" role="status" aria-live="polite">Loading your friends…</p>;
  if (state === 'signed-out') {
    return (
      <div className="auth-result">
        <h2>Sign in to see your friends</h2>
        <p>Your friend list and requests are private to your account.</p>
        <Link className="button-primary auth-action-link" href={`/login?next=${encodeURIComponent('/friends')}`}>Sign in</Link>
      </div>
    );
  }
  if (state === 'unavailable' || !data) {
    return (
      <div className="auth-result" role="status">
        <h2>Friends are unavailable</h2>
        <p>{message}</p>
        <button className="button-secondary" type="button" onClick={() => void loadFriends()}>Try again</button>
      </div>
    );
  }

  return (
    <div className="friends-panel">
      <form className="friend-add-form" onSubmit={addFriend}>
        <label htmlFor="friendUsername">Add by username</label>
        <p>Enter the exact username they use on Watch.</p>
        <div className="friend-add-controls">
          <div className="friend-username-field">
            <span aria-hidden="true">@</span>
            <input
              id="friendUsername"
              name="username"
              autoComplete="off"
              maxLength={25}
              value={username}
              onChange={(event) => setUsername(event.currentTarget.value)}
              placeholder="username"
              aria-describedby="friend-username-hint"
            />
          </div>
          <button className="button-primary" type="submit" disabled={busy !== null}>
            {busy === 'add' ? 'Sending…' : 'Send request'}
          </button>
        </div>
        <span id="friend-username-hint" className="field-hint">3–24 lowercase letters, numbers, or underscores.</span>
      </form>

      <section className="friend-section" aria-labelledby="friend-list-title">
        <div className="friend-section-heading">
          <div>
            <h2 id="friend-list-title">Friends</h2>
            <p>{data.friends.length} {data.friends.length === 1 ? 'person' : 'people'} in your circle · {data.friends.filter((friend) => friend.presence.status === 'online').length} online</p>
          </div>
          <button className="text-action" type="button" onClick={() => void loadFriends(false)}>Refresh</button>
        </div>
        {data.friends.length > 0 ? (
          <>
            <label className="friend-search" htmlFor="friendSearch">
              <span>Search friends</span>
              <input id="friendSearch" type="search" value={search} onChange={(event) => setSearch(event.currentTarget.value)} placeholder="Name or @username" />
            </label>
            {visibleFriends.length ? (
              <ul className="friend-list">
                {visibleFriends.map((friend) => <FriendRow key={friend.id} friend={friend} busy={busy !== null} onRemove={() => void runAction(`remove:${friend.id}`, `/api/friends/${encodeURIComponent(friend.id)}`, 'DELETE', `Removed @${friend.username}.`)} onBlock={() => void blockUser(friend.id, friend.username)} />)}
              </ul>
            ) : <p className="friend-empty">No friends match that search.</p>}
          </>
        ) : <p className="friend-empty">Your friend list is empty. Send a request to get started.</p>}
      </section>

      <section className="friend-section" aria-labelledby="incoming-title">
        <div className="friend-section-heading">
          <div><h2 id="incoming-title">Incoming requests</h2><p>People who would like to add you.</p></div>
          <span className="friend-count">{data.incomingRequests.length}</span>
        </div>
        {data.incomingRequests.length ? (
          <ul className="friend-list">
            {data.incomingRequests.map((request) => <RequestRow key={request.id} request={request} mode="incoming" busy={busy !== null} onAccept={() => void runAction(`accept:${request.id}`, `/api/friends/requests/${encodeURIComponent(request.id)}/accept`, 'POST', `You and @${request.user.username} are now friends.`)} onRemove={() => void runAction(`decline:${request.id}`, `/api/friends/requests/${encodeURIComponent(request.id)}`, 'DELETE', 'Friend request declined.')} onBlock={() => void blockUser(request.user.id, request.user.username)} />)}
          </ul>
        ) : <p className="friend-empty">No incoming requests right now.</p>}
      </section>

      <section className="friend-section" aria-labelledby="outgoing-title">
        <div className="friend-section-heading">
          <div><h2 id="outgoing-title">Sent requests</h2><p>Requests waiting for a response.</p></div>
          <span className="friend-count">{data.outgoingRequests.length}</span>
        </div>
        {data.outgoingRequests.length ? (
          <ul className="friend-list">
            {data.outgoingRequests.map((request) => <RequestRow key={request.id} request={request} mode="outgoing" busy={busy !== null} onAccept={() => undefined} onRemove={() => void runAction(`cancel:${request.id}`, `/api/friends/requests/${encodeURIComponent(request.id)}`, 'DELETE', `Request to @${request.user.username} cancelled.`)} onBlock={() => void blockUser(request.user.id, request.user.username)} />)}
          </ul>
        ) : <p className="friend-empty">You have no pending requests.</p>}
      </section>

      <BlockedAccountsSection
        users={blockedUsers}
        loaded={blocksLoaded}
        error={blocksError}
        busy={busy !== null}
        unblockingUserId={unblockingUserId}
        onRefresh={() => void loadBlockedUsers()}
        onUnblock={(userId, targetUsername) => void unblockUser(userId, targetUsername)}
      />
      <p className="friend-feedback" role="status" aria-live="polite">{message}</p>
    </div>
  );
}

function FriendRow({ friend, busy, onRemove, onBlock }: { friend: Friend; busy: boolean; onRemove: () => void; onBlock: () => void }) {
  return (
    <li className="friend-row">
      <span className="friend-avatar" aria-hidden="true">{friend.displayName.slice(0, 1).toUpperCase()}</span>
      <span className="friend-copy"><strong>{friend.displayName}</strong><span>@{friend.username}</span>{friend.statusText ? <span className="custom-status-text">{friend.statusText}</span> : null}</span>
      <span className={`friend-presence friend-presence-${friend.presence.status}`}>
        <span className="badge-dot" aria-hidden="true" />{friend.presence.status === 'online' ? 'Online' : 'Offline'}
      </span>
      <Link className="friend-row-action" href={`/messages?userId=${encodeURIComponent(friend.id)}`} aria-label={`Message @${friend.username}`}>Message</Link>
      <button className="friend-row-action" type="button" onClick={onRemove} disabled={busy} aria-label={`Remove @${friend.username}`}>Remove</button>
      <button className="friend-row-action" type="button" onClick={onBlock} disabled={busy} aria-label={`Block @${friend.username}`}>Block</button>
    </li>
  );
}

function RequestRow({ request, mode, busy, onAccept, onRemove, onBlock }: {
  request: FriendRequest;
  mode: 'incoming' | 'outgoing';
  busy: boolean;
  onAccept: () => void;
  onRemove: () => void;
  onBlock: () => void;
}) {
  return (
    <li className="friend-row">
      <span className="friend-avatar" aria-hidden="true">{request.user.displayName.slice(0, 1).toUpperCase()}</span>
      <span className="friend-copy"><strong>{request.user.displayName}</strong><span>@{request.user.username}</span></span>
      <span className="request-actions">
        {mode === 'incoming' ? <button className="button-primary friend-request-button" type="button" onClick={onAccept} disabled={busy}>Accept</button> : null}
        <button className="friend-row-action" type="button" onClick={onRemove} disabled={busy}>{mode === 'incoming' ? 'Decline' : 'Cancel'}</button>
        <button className="friend-row-action" type="button" onClick={onBlock} disabled={busy} aria-label={`Block @${request.user.username}`}>Block</button>
      </span>
    </li>
  );
}
