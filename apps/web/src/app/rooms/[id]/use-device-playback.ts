'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { PlaybackSnapshot } from '../../playback-contracts';

function expectedPositionSeconds(snapshot: PlaybackSnapshot, serverOffsetMs: number, nowMs: number): number {
  const base = snapshot.positionMs / 1_000;
  if (!snapshot.isPlaying) return base;
  const updatedAtMs = Date.parse(snapshot.updatedAt);
  if (!Number.isFinite(updatedAtMs)) return base;
  const elapsed = Math.max(0, nowMs + serverOffsetMs - updatedAtMs) / 1_000;
  return base + elapsed * snapshot.playbackRate;
}

export function useDevicePlayback({
  playback,
  getPlaybackSnapshot,
  getServerOffsetMs,
}: {
  playback: PlaybackSnapshot | null;
  getPlaybackSnapshot(): PlaybackSnapshot | null;
  getServerOffsetMs(): number;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const localMediaPermissionRef = useRef<string | null>(null);
  const sharedSourceRef = useRef<string | null>(null);
  const lastTimeDisplayRef = useRef(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [localSourceLoaded, setLocalSourceLoaded] = useState(false);
  const [localSourceUrl, setLocalSourceUrl] = useState<string | null>(null);
  const [localMessage, setLocalMessage] = useState('');

  useEffect(() => {
    const source = playback?.sourceUrl ?? null;
    if (source === sharedSourceRef.current) return;
    sharedSourceRef.current = source;
    const accepted = Boolean(source && localMediaPermissionRef.current === source);
    if (!accepted) localMediaPermissionRef.current = null;
    setLocalSourceLoaded(accepted);
    setLocalSourceUrl(accepted ? source : null);
    setLocalMessage('');
  }, [playback?.sourceUrl]);

  const synchronizeLocalPlayer = useCallback(() => {
    const video = videoRef.current;
    const snapshot = getPlaybackSnapshot();
    if (!localSourceLoaded || !video || !snapshot?.sourceUrl || localSourceUrl !== snapshot.sourceUrl || video.readyState < HTMLMediaElement.HAVE_METADATA) return;

    let target = expectedPositionSeconds(snapshot, getServerOffsetMs(), Date.now());
    if (snapshot.loop && Number.isFinite(video.duration) && video.duration > 0) target %= video.duration;
    if (Number.isFinite(video.duration) && video.duration > 0) target = Math.min(target, Math.max(0, video.duration - 0.05));

    const drift = target - video.currentTime;
    if (Math.abs(drift) > 1.25) {
      try { video.currentTime = target; } catch { /* Browser metadata may be changing. */ }
      video.playbackRate = snapshot.playbackRate;
    } else if (Math.abs(drift) > 0.15) {
      const correction = Math.sign(drift) * Math.min(0.08, Math.abs(drift) * 0.04);
      video.playbackRate = Math.max(0.25, Math.min(2, snapshot.playbackRate + correction));
    } else {
      video.playbackRate = snapshot.playbackRate;
    }
    video.loop = snapshot.loop;

    if (snapshot.isPlaying && video.paused) {
      void video.play().then(() => setLocalMessage('')).catch(() => {
        setLocalMessage('Your browser blocked automatic playback. Press “Play on this device” to start the synchronized video.');
      });
    } else if (!snapshot.isPlaying && !video.paused) {
      video.pause();
    }
  }, [getPlaybackSnapshot, getServerOffsetMs, localSourceLoaded, localSourceUrl]);

  useEffect(() => {
    const syncWhenVisible = () => {
      if (document.visibilityState === 'visible') synchronizeLocalPlayer();
    };
    const timer = window.setInterval(syncWhenVisible, 1_500);
    syncWhenVisible();
    document.addEventListener('visibilitychange', syncWhenVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', syncWhenVisible);
    };
  }, [
    synchronizeLocalPlayer,
    localSourceLoaded,
    playback?.revision,
    playback?.sourceUrl,
    playback?.isPlaying,
    playback?.positionMs,
    playback?.playbackRate,
    playback?.loop,
  ]);

  function allowSource(sourceUrl: string) {
    localMediaPermissionRef.current = sourceUrl;
  }

  function revokeSourcePermission() {
    localMediaPermissionRef.current = null;
    setLocalSourceLoaded(false);
    setLocalSourceUrl(null);
  }

  function loadOnThisDevice() {
    const source = getPlaybackSnapshot()?.sourceUrl;
    if (!source) return;
    localMediaPermissionRef.current = source;
    setLocalSourceLoaded(true);
    setLocalSourceUrl(source);
    setLocalMessage('');
  }

  function markSourceLoaded(sourceUrl: string) {
    if (localMediaPermissionRef.current !== sourceUrl || getPlaybackSnapshot()?.sourceUrl !== sourceUrl) return;
    setLocalSourceLoaded(true);
    setLocalSourceUrl(sourceUrl);
    setLocalMessage('');
  }

  function unloadOnThisDevice() {
    localMediaPermissionRef.current = null;
    setLocalSourceLoaded(false);
    setLocalSourceUrl(null);
    setLocalMessage('Media was unloaded on this device.');
  }

  function setCurrentPosition(value: number) {
    setCurrentTime(value);
    if (videoRef.current) videoRef.current.currentTime = value;
  }

  function onVideoTimeUpdate() {
    const video = videoRef.current;
    if (!video) return;
    const now = Date.now();
    if (now - lastTimeDisplayRef.current >= 500) {
      lastTimeDisplayRef.current = now;
      setCurrentTime(video.currentTime);
    }
  }

  function onLoadedMetadata() {
    const video = videoRef.current;
    if (!video) return;
    setDuration(Number.isFinite(video.duration) ? video.duration : 0);
    synchronizeLocalPlayer();
  }

  async function startLocalPlayback() {
    try {
      await videoRef.current?.play();
      setLocalMessage('');
    } catch {
      setLocalMessage('This browser could not start the media. Check the URL and format.');
    }
  }

  return {
    videoRef,
    currentTime,
    duration,
    localSourceLoaded,
    localSourceUrl,
    localMessage,
    setLocalMessage,
    allowSource,
    revokeSourcePermission,
    markSourceLoaded,
    loadOnThisDevice,
    unloadOnThisDevice,
    setCurrentPosition,
    onTimeUpdate: onVideoTimeUpdate,
    onLoadedMetadata,
    onVideoError: () => setLocalMessage('This browser could not play the media URL or format.'),
    startLocalPlayback,
  };
}
