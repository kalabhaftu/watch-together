'use client';

import { useEffect, useState, type RefObject } from 'react';

export function VideoBufferingIndicator({ videoRef, sourceKey }: {
  videoRef: RefObject<HTMLVideoElement | null>;
  sourceKey: string;
}) {
  const [buffering, setBuffering] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    let timer: number | null = null;
    const clear = () => {
      if (timer !== null) window.clearTimeout(timer);
      timer = null;
      setBuffering(false);
    };
    const waiting = () => {
      if (video.paused || video.ended || video.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA || timer !== null) return;
      timer = window.setTimeout(() => {
        timer = null;
        if (!video.paused && !video.ended && video.readyState < HTMLMediaElement.HAVE_FUTURE_DATA) setBuffering(true);
      }, 300);
    };
    clear();
    video.addEventListener('waiting', waiting);
    video.addEventListener('stalled', waiting);
    video.addEventListener('playing', clear);
    video.addEventListener('canplay', clear);
    video.addEventListener('pause', clear);
    video.addEventListener('ended', clear);
    video.addEventListener('emptied', clear);
    video.addEventListener('error', clear);
    return () => {
      if (timer !== null) window.clearTimeout(timer);
      video.removeEventListener('waiting', waiting);
      video.removeEventListener('stalled', waiting);
      for (const event of ['playing', 'canplay', 'pause', 'ended', 'emptied', 'error']) video.removeEventListener(event, clear);
    };
  }, [sourceKey, videoRef]);

  return buffering ? <span className="video-buffering-indicator" role="status">Buffering on this device…</span> : null;
}
