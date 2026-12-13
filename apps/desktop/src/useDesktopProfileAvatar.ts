import { useEffect, useState } from 'react';
import { getDesktopProfilePhoto } from './desktop-profile-photo-client';

type AvatarPhoto = { viewerId: string; targetId: string; url: string };

export function useDesktopProfileAvatar(viewerId: string, targetId: string): string | null {
  const [photo, setPhoto] = useState<AvatarPhoto | null>(null);

  useEffect(() => {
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
  }, [viewerId, targetId]);

  return photo?.viewerId === viewerId && photo.targetId === targetId ? photo.url : null;
}
