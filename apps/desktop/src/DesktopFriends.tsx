import { useMemo, useState } from 'react';
import type { DesktopFriend, DesktopFriendRequest } from './desktop-friends-contracts';
import { useDesktopFriends } from './useDesktopFriends';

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
  const [search, setSearch] = useState('');
  const {
    state,
    book,
    username,
    setUsername,
    refreshing,
    busyAction,
    error,
    feedback,
    loadFriends,
    sendRequest,
    acceptRequest,
    removeRequest,
    removeFriend,
  } = useDesktopFriends();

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
                {visibleFriends.map((friend) => <FriendRow key={friend.id} friend={friend} busy={busy} actionLabel={busyAction === `remove:${friend.id}` ? 'Removing…' : 'Remove'} onRemove={() => { if (window.confirm(`Remove @${friend.username} from your friends?`)) void removeFriend(friend); }} />)}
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
