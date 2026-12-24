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

const photoAvailabilityCache = new Map<string, boolean>();
const pendingAvailability = new Map<string, Promise<boolean>>();

async function readPhotoAvailability(userId: string): Promise<boolean> {
  const cached = photoAvailabilityCache.get(userId);
  if (cached !== undefined) return cached;
  const pending = pendingAvailability.get(userId);
  if (pending) return pending;
  const request = (async () => {
    try {
      const response = await fetch(`/api/profile-photos/${encodeURIComponent(userId)}/availability`, {
        credentials: 'same-origin',
        cache: 'no-store',
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) return false;
      const payload: unknown = await response.json();
      const available =
        typeof payload === 'object' &&
        payload !== null &&
        'available' in payload &&
        typeof payload.available === 'boolean'
          ? payload.available
          : false;
      photoAvailabilityCache.set(userId, available);
      return available;
    } catch {
      // Do not fall back to requesting the image; that would produce a 404 for
      // users without a photo. A later mount can retry the metadata check.
      return false;
    } finally {
      pendingAvailability.delete(userId);
    }
  })();
  pendingAvailability.set(userId, request);
  return request;
}

export function ProfileAvatar({ userId, initials, className, previewSrc }: ProfileAvatarProps) {
  const [revision, setRevision] = useState(0);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [available, setAvailable] = useState<boolean | null>(() => (
    previewSrc ? true : photoAvailabilityCache.get(userId) ?? null
  ));
  const photoSrc = previewSrc ?? `/api/profile-photos/${encodeURIComponent(userId)}?v=${revision}`;
  const hasPhoto = loadedSrc === photoSrc && failedSrc !== photoSrc;

  useEffect(() => {
    if (previewSrc) {
      setAvailable(true);
      return;
    }
    let cancelled = false;
    const cached = photoAvailabilityCache.get(userId);
    if (cached !== undefined) {
      setAvailable(cached);
      return;
    }
    setAvailable(null);
    void readPhotoAvailability(userId).then((result) => {
      if (!cancelled) setAvailable(result);
    });
    return () => {
      cancelled = true;
    };
  }, [previewSrc, revision, userId]);

  useEffect(() => {
    function onPhotoChanged(event: Event) {
      const detail = (event as ProfilePhotoChangedEvent).detail;
      if (detail?.userId === userId) {
        photoAvailabilityCache.delete(userId);
        pendingAvailability.delete(userId);
        setLoadedSrc(null);
        setFailedSrc(null);
        setAvailable(null);
        setRevision((value) => value + 1);
      }
    }

    window.addEventListener(PROFILE_PHOTO_CHANGED_EVENT, onPhotoChanged);
    return () => window.removeEventListener(PROFILE_PHOTO_CHANGED_EVENT, onPhotoChanged);
  }, [userId]);

  return (
    <span className={[styles.avatar, className].filter(Boolean).join(' ')} aria-hidden="true">
      <span className={styles.initials}>{initials}</span>
      {available === true && failedSrc !== photoSrc ? (
        <img
          className={`${styles.photo}${hasPhoto ? ` ${styles.photoLoaded}` : ''}`}
          src={photoSrc}
          alt=""
          loading={previewSrc ? 'eager' : 'lazy'}
          onLoad={() => setLoadedSrc(photoSrc)}
          onError={() => {
            photoAvailabilityCache.set(userId, false);
            setFailedSrc(photoSrc);
          }}
        />
      ) : null}
    </span>
  );
}
