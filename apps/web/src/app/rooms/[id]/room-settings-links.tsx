'use client';

import Link from 'next/link';
import { RoomCoverImage } from './room-cover-image';
import styles from './cover/room-cover-settings.module.css';

export function RoomSettingsLinks({ roomId, isOwner, isModerator, coverRevision }: {
  roomId: string;
  isOwner: boolean;
  isModerator: boolean;
  coverRevision: number | null;
}) {
  const base = `/rooms/${encodeURIComponent(roomId)}`;
  return <section aria-label="Additional room settings" className={styles.settings}>
    {coverRevision !== null && <RoomCoverImage key={`${roomId}:${coverRevision}`} roomId={roomId} revision={coverRevision} className={styles.cover} />}
    <Link className="button-secondary" href={`${base}/cover`} prefetch={false}>
      {isOwner ? 'Manage room cover' : 'View room cover'}
    </Link>
    {isOwner && <Link className="button-secondary" href={`${base}/join-settings`} prefetch={false}>Join settings</Link>}
    {(isOwner || isModerator) && <Link className="button-secondary" href={`${base}/moderation`} prefetch={false}>Room moderation</Link>}
  </section>;
}
