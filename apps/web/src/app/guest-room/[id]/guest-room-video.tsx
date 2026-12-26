'use client';

import { useEffect, useId, useRef, useState } from 'react';
import type { PlaybackSnapshot } from '../../playback-contracts';
import { isDashMediaSourceUrl } from '../../../../../../packages/contracts/dash-playback';
import { isHlsMediaSourceUrl } from '../../../../../../packages/contracts/hls-playback';
import { useDashMediaSource } from '../../media-playback/use-dash-media-source';
import { DashTrackControls } from '../../media-playback/dash-track-controls';
import { useHlsMediaSource } from '../../media-playback/use-hls-media-source';
import { expectedPlaybackPositionSeconds } from '../../rooms/[id]/playback-sync-clock';
import { GuestPlaybackControls, type GuestControlIntent } from './guest-playback-controls';
import styles from './guest-room.module.css';

export function GuestRoomVideo({ snapshot, url, offset, canControl, busy, onCommand }: {
  snapshot: PlaybackSnapshot; url: string; offset: number; canControl: boolean; busy: boolean;
  onCommand(command: GuestControlIntent): void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const controlId = useId();
  const [blocked, setBlocked] = useState(false);
  const [error, setError] = useState(false);
  const [duration, setDuration] = useState(0);
  const isHls = isHlsMediaSourceUrl(url);
  const isDash = isDashMediaSourceUrl(url);
  const hls = useHlsMediaSource({
    sourceUrl: isHls ? url : null,
    enabled: isHls,
    videoRef: video,
    accountQualityMode: 'auto',
    onPlaybackError: () => setError(true),
  });
  const dash = useDashMediaSource({
    sourceUrl: isDash ? url : null,
    enabled: isDash,
    videoRef: video,
    onPlaybackError: () => setError(true),
  });

  useEffect(() => {
    const element = video.current;
    if (!element) return;
    let active = true;
    function sync() {
      if (!element || element.readyState < 1) return;
      const target = expectedPlaybackPositionSeconds(snapshot, offset, Date.now());
      if (Math.abs(element.currentTime - target) > 1.25)
        element.currentTime = Math.min(target, element.duration || target);
      element.playbackRate = snapshot.playbackRate;
      element.loop = snapshot.loop;
      if (!snapshot.isPlaying) element.pause();
      else if (element.paused)
        void element
          .play()
          .then(() => {
            if (active) setBlocked(false);
          })
          .catch(() => {
            if (active) setBlocked(true);
          });
    }
    sync();
    element.addEventListener('loadedmetadata', sync);
    return () => {
      active = false;
      element.removeEventListener('loadedmetadata', sync);
    };
  }, [snapshot, offset]);

  return (
    <div>
      <video
        ref={video}
        src={!isDash && (!isHls || hls.qualitySupport === 'native') ? url : undefined}
        playsInline
        onLoadedMetadata={(event) => setDuration(Number.isFinite(event.currentTarget.duration) ? event.currentTarget.duration : 0)}
        onError={() => setError(true)}
        aria-label={snapshot.title || 'Room video'}
      />
      <GuestPlaybackControls snapshot={snapshot} offset={offset} duration={duration}
        enabled={canControl} busy={busy} onCommand={onCommand} />
      <div className={styles.transport}>
        <label>Volume <input type="range" min={0} max={1} step={0.01} defaultValue={1}
          onChange={(event) => { if (video.current) video.current.volume = Number(event.target.value); }} /></label>
        <button className="button-secondary" type="button" onClick={() => void video.current?.requestFullscreen?.()}>Fullscreen</button>
      </div>
      <DashTrackControls id={controlId} selection={dash} />
      {error && <p role="alert">This video could not play on your device.</p>}
      {blocked && !error && (
        <button
          className="button-secondary"
          type="button"
          onClick={() => {
            void video.current
              ?.play()
              .then(() => setBlocked(false))
              .catch(() => setBlocked(true));
          }}
        >
          Start playback
        </button>
      )}
    </div>
  );
}
