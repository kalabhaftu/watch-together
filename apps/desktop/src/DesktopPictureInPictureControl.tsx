import type { RefObject } from 'react';
import { useDesktopPictureInPicture } from './useDesktopPictureInPicture';

type DesktopPictureInPictureControlProps = {
  videoRef: RefObject<HTMLVideoElement | null>;
  enabled: boolean;
  mediaKey: string | null;
};

export function DesktopPictureInPictureControl({
  videoRef,
  enabled,
  mediaKey,
}: DesktopPictureInPictureControlProps) {
  const pictureInPicture = useDesktopPictureInPicture(videoRef, enabled, mediaKey);
  if (!enabled || !pictureInPicture.supported) return null;

  return (
    <>
      <button
        className="secondary-button"
        type="button"
        aria-pressed={pictureInPicture.active}
        onClick={() => void pictureInPicture.toggle()}
      >
        {pictureInPicture.active ? 'Exit picture in picture' : 'Picture in picture on this device'}
      </button>
      {pictureInPicture.error ? <span className="desktop-cinema-error" role="alert">{pictureInPicture.error}</span> : null}
    </>
  );
}
