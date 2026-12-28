'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { PlaybackSnapshot } from '../../playback-contracts';
import { seekablePlaybackTarget } from '../../rooms/[id]/playback-seekable-target';
import { expectedPlaybackPositionSeconds, playbackNowMs } from '../../rooms/[id]/playback-sync-clock';
import { useVideoPlayIntent } from '../../rooms/[id]/use-video-play-intent';

export function useGuestVideoSync(
  videoRef: RefObject<HTMLVideoElement | null>, snapshot: PlaybackSnapshot, offset: number, url: string,
) {
  const latest = useRef({ snapshot, offset });
  latest.current = { snapshot, offset };
  const [message, setMessage] = useState('');
  const { requestPlay, cancelPlay } = useVideoPlayIntent(videoRef, url, setMessage);

  const synchronize = useCallback(() => {
    const video = videoRef.current;
    if (!video || video.readyState < HTMLMediaElement.HAVE_METADATA) return;
    const { snapshot: current, offset: clockOffset } = latest.current;
    let target = expectedPlaybackPositionSeconds(current, clockOffset, playbackNowMs());
    if (Number.isFinite(video.duration) && video.duration > 0) {
      if (current.loop && current.isPlaying) target %= video.duration;
      target = Math.min(target, current.isPlaying ? Math.max(0, video.duration - 0.05) : video.duration);
    }
    video.loop = current.loop;
    if (!current.isPlaying) {
      if (cancelPlay()) setMessage('');
      if (!video.paused) video.pause();
    }
    const drift = target - video.currentTime;
    if (!video.seeking && Math.abs(drift) > (current.isPlaying ? 1.25 : 0.05)) {
      const seekable = seekablePlaybackTarget(video, target);
      if (seekable !== null) {
        try { video.currentTime = seekable; } catch { /* The timeline may have changed. */ }
      }
      video.playbackRate = current.playbackRate;
    } else if (current.isPlaying && Math.abs(drift) > 0.15) {
      const correction = Math.sign(drift) * Math.min(0.08, Math.abs(drift) * 0.04);
      video.playbackRate = Math.max(0.25, Math.min(2, current.playbackRate + correction));
    } else {
      video.playbackRate = current.playbackRate;
    }
    if (current.isPlaying && video.paused) void requestPlay(video);
  }, [cancelPlay, requestPlay, videoRef]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const whenVisible = () => { if (document.visibilityState === 'visible') synchronize(); };
    synchronize();
    video.addEventListener('loadedmetadata', synchronize);
    video.addEventListener('seeked', synchronize);
    document.addEventListener('visibilitychange', whenVisible);
    const timer = window.setInterval(whenVisible, 1_500);
    return () => {
      window.clearInterval(timer);
      video.removeEventListener('loadedmetadata', synchronize);
      video.removeEventListener('seeked', synchronize);
      document.removeEventListener('visibilitychange', whenVisible);
    };
  }, [snapshot.revision, synchronize, videoRef]);

  const start = useCallback(() => {
    if (videoRef.current && latest.current.snapshot.isPlaying) void requestPlay(videoRef.current, true);
  }, [requestPlay, videoRef]);
  return { message, start };
}
