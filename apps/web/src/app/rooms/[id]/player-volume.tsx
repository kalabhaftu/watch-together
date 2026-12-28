'use client';

import { useEffect, useState, type RefObject } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { VolumeHighIcon, VolumeMuteIcon } from '@hugeicons/core-free-icons';

export function PlayerVolume({
  mediaRef,
  level: controlledLevel,
  onLevelChange,
  onToggleMute,
}: {
  mediaRef?: RefObject<HTMLMediaElement | null>;
  level?: number;
  onLevelChange?(level: number): void;
  onToggleMute?(): void;
}) {
  const [level, setLevel] = useState(1);
  useEffect(() => {
    const media = mediaRef?.current;
    if (!media) return;
    const sync = () => setLevel(media.muted ? 0 : media.volume);
    sync();
    media.addEventListener('volumechange', sync);
    return () => media.removeEventListener('volumechange', sync);
  }, [mediaRef]);

  const visibleLevel = controlledLevel ?? level;

  function changeLevel(next: number) {
    if (onLevelChange) {
      onLevelChange(next);
      return;
    }
    const media = mediaRef?.current;
    if (!media) return;
    media.volume = next;
    media.muted = next === 0;
    if (next > 0) setLevel(next);
  }

  function toggleMute() {
    if (onToggleMute) {
      onToggleMute();
      return;
    }
    const media = mediaRef?.current;
    if (!media) return;
    if (media.muted || media.volume === 0) {
      media.volume = media.volume || 1;
      media.muted = false;
      setLevel(media.volume);
    } else {
      media.muted = true;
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
