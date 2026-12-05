'use client';

import Link from 'next/link';
import { ProfileAvatar } from '../profile-photos/profile-avatar';
import { useHomeOnlineFriendsPreview } from './use-home-online-friends-preview';
import styles from './home-online-friends-preview.module.css';

export function HomeOnlineFriendsPreview() {
  const { state, friends } = useHomeOnlineFriendsPreview();

  if (state !== 'ready' || friends.length === 0) return null;

  return (
    <section className={styles.section} aria-labelledby="home-online-friends-title">
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>Your circle</p>
          <h2 id="home-online-friends-title">Online friends</h2>
        </div>
        <Link className={styles.allFriends} href="/friends">View friends</Link>
      </header>
      <ul className={styles.list}>
        {friends.map((friend) => (
          <li className={styles.card} key={friend.id}>
            <ProfileAvatar
              userId={friend.id}
              initials={Array.from(friend.displayName.trim())[0]?.toUpperCase() ?? 'W'}
              className={styles.avatar}
            />
            <span className={styles.copy}>
              <strong title={friend.displayName}>{friend.displayName}</strong>
              <span>@{friend.username}</span>
            </span>
            <span className={styles.presence}>
              <span aria-hidden="true" />Online
            </span>
            <Link
              className={styles.messageAction}
              href={`/messages?userId=${encodeURIComponent(friend.id)}`}
              aria-label={`Message @${friend.username}`}
            >
              Message
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
