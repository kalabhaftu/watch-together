'use client';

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
        className="button-secondary playback-picture-in-picture-button"
        type="button"
        aria-pressed={pictureInPicture.active}
        onClick={() => void pictureInPicture.toggle()}
      >
        {pictureInPicture.active ? 'Exit picture in picture' : 'Picture in picture'}
      </button>
      {pictureInPicture.error ? <span className="playback-cinema-error" role="alert">{pictureInPicture.error}</span> : null}
    </>
  );
}
