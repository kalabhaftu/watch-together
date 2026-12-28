'use client';
import { HugeiconsIcon } from '@hugeicons/react';
import { PictureInPictureIcon } from '@hugeicons/core-free-icons';

import type { RefObject } from 'react';
import { usePictureInPicture } from './use-picture-in-picture';

export function PlaybackPictureInPictureControl({
  videoRef,
  enabled,
}: {
  videoRef: RefObject<HTMLVideoElement | null>;
  enabled: boolean;
}) {
  const pictureInPicture = usePictureInPicture(videoRef, enabled);
  if (!pictureInPicture.supported) return null;

  return (
    <>
      <button
        aria-label={pictureInPicture.active ? 'Exit picture in picture' : 'Picture in picture'}
        type="button"
        aria-pressed={pictureInPicture.active}
        onClick={() => void pictureInPicture.toggle()}
      >
        <HugeiconsIcon icon={PictureInPictureIcon} size={18} aria-hidden />
      </button>
      {pictureInPicture.error ? (
        <span className="playback-cinema-error" role="alert">
          {pictureInPicture.error}
        </span>
      ) : null}
    </>
  );
}
