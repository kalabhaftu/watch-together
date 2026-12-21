'use client';

import { useEffect, useState, type RefObject } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { VolumeHighIcon, VolumeMuteIcon } from '@hugeicons/core-free-icons';

export function PlayerVolume({
  videoRef,
  level: controlledLevel,
  onLevelChange,
  onToggleMute,
}: {
  videoRef?: RefObject<HTMLVideoElement | null>;
  level?: number;
  onLevelChange?(level: number): void;
  onToggleMute?(): void;
}) {
  const [level, setLevel] = useState(1);
  useEffect(() => {
    const video = videoRef?.current;
    if (!video) return;
    const sync = () => setLevel(video.muted ? 0 : video.volume);
    sync();
    video.addEventListener('volumechange', sync);
    return () => video.removeEventListener('volumechange', sync);
  }, [videoRef]);

  const visibleLevel = controlledLevel ?? level;

  function changeLevel(next: number) {
    if (onLevelChange) {
      onLevelChange(next);
      return;
    }
    const video = videoRef?.current;
    if (!video) return;
    video.volume = next;
    video.muted = next === 0;
    if (next > 0) setLevel(next);
  }

  function toggleMute() {
    if (onToggleMute) {
      onToggleMute();
      return;
    }
    const video = videoRef?.current;
    if (!video) return;
    if (video.muted || video.volume === 0) {
      video.volume = video.volume || 1;
      video.muted = false;
      setLevel(video.volume);
    } else {
      video.muted = true;
      setLevel(0);
    }
  }

  return (
    <div className="player-volume">
      <button
        type="button"
        aria-label={visibleLevel ? 'Mute' : 'Unmute'}
        onClick={toggleMute}
      >
        <HugeiconsIcon icon={visibleLevel ? VolumeHighIcon : VolumeMuteIcon} size={19} aria-hidden />
      </button>
      <input
        type="range"
        aria-label="Volume"
        min="0"
        max="1"
        step="0.01"
        value={visibleLevel}
        onChange={(event) => changeLevel(Number(event.currentTarget.value))}
      />
    </div>
  );
}
