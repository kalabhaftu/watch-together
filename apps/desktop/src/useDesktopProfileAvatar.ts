import { useEffect, useState, type RefCallback } from 'react';
import { getDesktopProfilePhoto } from './desktop-profile-photo-client';
import {
  DESKTOP_PROFILE_PHOTO_ACCESS_CHANGED_EVENT,
  readDesktopProfilePhotoChangedUserId,
} from './desktop-profile-photo-events';

type AvatarPhoto = { viewerId: string; targetId: string; url: string };

export function useDesktopProfileAvatar(viewerId: string, targetId: string): [string | null, RefCallback<HTMLSpanElement>] {
  const [photo, setPhoto] = useState<AvatarPhoto | null>(null);
  const [element, setElement] = useState<HTMLSpanElement | null>(null);
  const [visible, setVisible] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    setVisible(false);
    if (!element) return;
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) {
        setVisible(true);
        observer.disconnect();
      }
    }, { rootMargin: '96px' });
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);

  useEffect(() => {
    const refreshIfVisible = () => {
      if (visible && document.visibilityState === 'visible') setRevision((value) => value + 1);
    };
    const onPhotoChanged = (event: Event) => {
      const changedUserId = readDesktopProfilePhotoChangedUserId(event);
      if (visible && (changedUserId === null || changedUserId === targetId.toLowerCase())) {
        setRevision((value) => value + 1);
      }
    };
    window.addEventListener(DESKTOP_PROFILE_PHOTO_ACCESS_CHANGED_EVENT, onPhotoChanged);
    document.addEventListener('visibilitychange', refreshIfVisible);
    return () => {
      window.removeEventListener(DESKTOP_PROFILE_PHOTO_ACCESS_CHANGED_EVENT, onPhotoChanged);
      document.removeEventListener('visibilitychange', refreshIfVisible);
    };
  }, [targetId, visible]);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    let objectUrl: string | null = null;
    setPhoto(null);

    void getDesktopProfilePhoto(viewerId, targetId)
      .then((bytes) => {
        if (cancelled || !bytes) return;
        const safeBytes = Uint8Array.from(bytes);
        objectUrl = URL.createObjectURL(new Blob([safeBytes.buffer as ArrayBuffer], { type: 'image/png' }));
        setPhoto({ viewerId, targetId, url: objectUrl });
      })
      .catch(() => {
        // The initials fallback is sufficient when a photo is missing or temporarily unavailable.
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [viewerId, targetId, visible, revision]);

  return [photo?.viewerId === viewerId && photo.targetId === targetId ? photo.url : null, setElement];
}
