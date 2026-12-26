import { useMemo, useState } from 'react';
import type { Friend } from '../../../packages/contracts/friends';
import { DesktopProfileAvatar } from './DesktopProfileAvatar';

function dateLabel(value: string | null): string {
  if (!value) return 'Last seen is hidden';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'Last seen recently';
  return `Last seen ${new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)}`;
}

function avatarLetter(displayName: string): string {
  return Array.from(displayName)[0]?.toUpperCase() ?? 'W';
}

export function DesktopFriendsDirectory({
  accountId,
  friends,
  onlineOnly = false,
  busy,
  onRemove,
}: {
  accountId: string;
  friends: Friend[];
  onlineOnly?: boolean;
  busy: boolean;
  onRemove(friend: Friend): void;
}) {
  const [search, setSearch] = useState('');
  const normalized = search.trim().replace(/^@/, '').toLowerCase();
  const visibleFriends = useMemo(() => friends.filter((friend) => (!onlineOnly || friend.presence.status === 'online') && (!normalized ||
    friend.username.includes(normalized) || friend.displayName.toLowerCase().includes(normalized))), [friends, normalized, onlineOnly]);
  const onlineCount = friends.filter((friend) => friend.presence.status === 'online').length;

  return (
    <section className="desktop-friends-card" aria-labelledby="desktop-friends-list-title">
      <header className="desktop-friends-heading">
        <div><h2 id="desktop-friends-list-title">{onlineOnly ? 'Online friends' : 'All friends'} <span>{onlineOnly ? onlineCount : friends.length}</span></h2><p>{onlineCount} online</p></div>
      </header>
      {friends.length > 0 ? (
        <>
          <label className="desktop-friends-search" htmlFor="desktop-friend-search">Filter friends<input id="desktop-friend-search" type="search" value={search} onChange={(event) => setSearch(event.currentTarget.value)} placeholder="Name or @username" /></label>
          {visibleFriends.length ? (
            <ul className="desktop-friends-list">
              {visibleFriends.map((friend) => (
                <FriendRow key={friend.id} accountId={accountId} friend={friend} busy={busy} onRemove={() => {
                  if (window.confirm(`Remove @${friend.username} from your friends?`)) onRemove(friend);
                }} />
              ))}
            </ul>
          ) : <p className="desktop-friends-empty">{onlineOnly && !normalized ? 'No friends are online right now.' : 'No friends match that filter.'}</p>}
        </>
      ) : <p className="desktop-friends-empty">No friends yet. Search for a username to send a request.</p>}
    </section>
  );
}

function FriendRow({ accountId, friend, busy, onRemove }: {
  accountId: string;
  friend: Friend;
  busy: boolean;
  onRemove(): void;
}) {
  return (
    <li className="desktop-friend-row">
      <DesktopProfileAvatar viewerId={accountId} targetId={friend.id} initials={avatarLetter(friend.displayName)} />
      <span className="desktop-friend-copy"><strong>{friend.displayName}</strong><span>@{friend.username}</span>{friend.statusText ? <small>{friend.statusText}</small> : null}</span>
      <span className={`desktop-friend-presence is-${friend.presence.status}`}>
        <span aria-hidden="true" />{friend.presence.status === 'online' ? 'Online' : 'Offline'}
        {friend.presence.status === 'offline' ? <small>{dateLabel(friend.presence.lastSeenAt)}</small> : null}
      </span>
      <button className="text-button desktop-friend-action" type="button" onClick={onRemove} disabled={busy} aria-label={`Remove @${friend.username} from your friends`}>Remove</button>
    </li>
  );
}
