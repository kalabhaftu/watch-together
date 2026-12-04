'use client';

import { useEffect, useState } from 'react';
import styles from './profile-avatar.module.css';
import { PROFILE_PHOTO_CHANGED_EVENT } from './profile-photo-events';

type ProfileAvatarProps = {
  userId: string;
  initials: string;
  className?: string;
  previewSrc?: string;
};

type ProfilePhotoChangedEvent = CustomEvent<{ userId?: unknown }>;

export function ProfileAvatar({ userId, initials, className, previewSrc }: ProfileAvatarProps) {
  const [revision, setRevision] = useState(0);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const photoSrc = previewSrc ?? `/api/profile-photos/${encodeURIComponent(userId)}?v=${revision}`;
  const hasPhoto = loadedSrc === photoSrc && failedSrc !== photoSrc;

  useEffect(() => {
    function onPhotoChanged(event: Event) {
      const detail = (event as ProfilePhotoChangedEvent).detail;
      if (detail?.userId === userId) {
        setLoadedSrc(null);
        setFailedSrc(null);
        setRevision((value) => value + 1);
      }
    }

    window.addEventListener(PROFILE_PHOTO_CHANGED_EVENT, onPhotoChanged);
    return () => window.removeEventListener(PROFILE_PHOTO_CHANGED_EVENT, onPhotoChanged);
  }, [userId]);

  return (
    <span className={[styles.avatar, className].filter(Boolean).join(' ')} aria-hidden="true">
      <span className={styles.initials}>{initials}</span>
      {failedSrc !== photoSrc ? (
        <img
          className={`${styles.photo}${hasPhoto ? ` ${styles.photoLoaded}` : ''}`}
          src={photoSrc}
          alt=""
          loading={previewSrc ? 'eager' : 'lazy'}
          onLoad={() => setLoadedSrc(photoSrc)}
          onError={() => setFailedSrc(photoSrc)}
        />
      ) : null}
    </span>
  );
}
