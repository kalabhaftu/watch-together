'use client';

import { useEffect, useRef, useState } from 'react';
import type { PlaybackSnapshot } from '../../playback-contracts';
import { useHlsMediaSource } from '../../media-playback/use-hls-media-source';
import { expectedPlaybackPositionSeconds } from '../../rooms/[id]/playback-sync-clock';

export function GuestRoomVideo({ snapshot, url, offset }: { snapshot: PlaybackSnapshot; url: string; offset: number }) {
  const video = useRef<HTMLVideoElement>(null);
  const [blocked, setBlocked] = useState(false);
  const [error, setError] = useState(false);
  const isHls = /\.m3u8$/i.test(new URL(url).pathname);
  const hls = useHlsMediaSource({
    sourceUrl: isHls ? url : null,
    enabled: isHls,
    videoRef: video,
    accountQualityMode: 'auto',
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
        src={!isHls || hls.qualitySupport === 'native' ? url : undefined}
        playsInline
        controls
        onError={() => setError(true)}
        aria-label={snapshot.title || 'Room video'}
      />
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
