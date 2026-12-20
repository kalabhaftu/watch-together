'use client';

import { useEffect, useState, type RefObject } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { VolumeHighIcon, VolumeMuteIcon } from '@hugeicons/core-free-icons';

export function PlayerVolume({ videoRef }: { videoRef: RefObject<HTMLVideoElement | null> }) {
  const [level, setLevel] = useState(1);
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const sync = () => setLevel(video.muted ? 0 : video.volume);
    sync();
    video.addEventListener('volumechange', sync);
    return () => video.removeEventListener('volumechange', sync);
  }, [videoRef]);

  return (
    <div className="player-volume">
      <button
        type="button"
        aria-label={level ? 'Mute' : 'Unmute'}
        onClick={() => {
          const video = videoRef.current;
          if (!video) return;
          if (!video.volume) video.volume = 1;
          video.muted = level > 0;
        }}
      >
        <HugeiconsIcon icon={level ? VolumeHighIcon : VolumeMuteIcon} size={19} aria-hidden />
      </button>
      <input
        type="range"
        aria-label="Volume"
        min="0"
        max="1"
        step="0.01"
        value={level}
        onChange={(event) => {
          const video = videoRef.current;
          if (video) {
            video.volume = Number(event.currentTarget.value);
            video.muted = false;
          }
        }}
      />
    </div>
  );
}
