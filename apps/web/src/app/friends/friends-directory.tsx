'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import type { Friend } from './friends-client';
import { ProfileAvatar } from '../profile-photos/profile-avatar';
import styles from './friends-panel.module.css';

export function FriendsDirectory({
  friends,
  busy,
  onRefresh,
  onRemove,
  onBlock,
}: {
  friends: Friend[];
  busy: boolean;
  onRefresh: () => void;
  onRemove: (friend: Friend) => void;
  onBlock: (friend: Friend) => void;
}) {
  const [search, setSearch] = useState('');
  const visibleFriends = useMemo(() => {
    const normalized = search.trim().replace(/^@/, '').toLowerCase();
    return friends.filter(
      (friend) =>
        !normalized || friend.username.includes(normalized) || friend.displayName.toLowerCase().includes(normalized),
    );
  }, [friends, search]);
  const onlineCount = friends.filter((friend) => friend.presence.status === 'online').length;

  return (
    <section className={styles.section} aria-labelledby="friend-list-title">
      <div className={styles.sectionHeading}>
        <div>
          <h2 id="friend-list-title">Friends</h2>
          <p>
            {friends.length} {friends.length === 1 ? 'person' : 'people'} in your circle · {onlineCount} online
          </p>
        </div>
        <button className="text-action" type="button" onClick={onRefresh}>
          Refresh
        </button>
      </div>
      {friends.length > 0 ? (
        <>
          <label className={styles.search} htmlFor="friendSearch">
            <span>Search friends</span>
            <input
              id="friendSearch"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.currentTarget.value)}
              placeholder="Name or @username"
            />
          </label>
          {visibleFriends.length ? (
            <ul className={styles.friendList}>
              {visibleFriends.map((friend) => (
                <FriendRow
                  key={friend.id}
                  friend={friend}
                  busy={busy}
                  onRemove={() => onRemove(friend)}
                  onBlock={() => onBlock(friend)}
                />
              ))}
            </ul>
          ) : (
            <p className={styles.empty}>No matches. Try another name.</p>
          )}
        </>
      ) : (
        <p className={styles.empty}>No friends yet. Search for a username to send a request.</p>
      )}
    </section>
  );
}

function FriendRow({
  friend,
  busy,
  onRemove,
  onBlock,
}: {
  friend: Friend;
  busy: boolean;
  onRemove: () => void;
  onBlock: () => void;
}) {
  return (
    <li className={styles.friendRow}>
      <ProfileAvatar
        userId={friend.id}
        initials={Array.from(friend.displayName.trim())[0]?.toUpperCase() ?? 'W'}
        className={styles.avatar}
      />
      <span className={styles.friendCopy}>
        <strong>{friend.displayName}</strong>
        <span>@{friend.username}</span>
        {friend.statusText ? <span className={styles.customStatusText}>{friend.statusText}</span> : null}
      </span>
      <span
        className={`${styles.presence} ${friend.presence.status === 'online' ? styles.presenceOnline : styles.presenceOffline}`}
      >
        <span className="badge-dot" aria-hidden="true" />
        {friend.presence.status === 'online' ? 'Online' : 'Offline'}
      </span>
      <Link
        className={styles.rowAction}
        href={`/messages?userId=${encodeURIComponent(friend.id)}`}
        aria-label={`Message @${friend.username}`}
      >
        Message
      </Link>
      <button
        className={styles.rowAction}
        type="button"
        onClick={onRemove}
        disabled={busy}
        aria-label={`Remove @${friend.username}`}
      >
        Remove
      </button>
      <button
        className={styles.rowAction}
        type="button"
        onClick={onBlock}
        disabled={busy}
        aria-label={`Block @${friend.username}`}
      >
        Block
      </button>
    </li>
  );
}
