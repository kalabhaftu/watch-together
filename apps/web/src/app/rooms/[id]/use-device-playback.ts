'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { playbackSourceKey, type PlaybackSnapshot } from '../../playback-contracts';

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
  mediaUrl,
  getPlaybackSnapshot,
  getServerOffsetMs,
}: {
  playback: PlaybackSnapshot | null;
  mediaUrl: string | null;
  getPlaybackSnapshot(): PlaybackSnapshot | null;
  getServerOffsetMs(): number;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const localMediaPermissionRef = useRef<string | null>(null);
  const sharedSourceRef = useRef<string | null>(null);
  const lastTimeDisplayRef = useRef(0);
  const sourceKey = playback ? playbackSourceKey(playback.source) : null;
  const isLocalFileSource = playback?.source.kind === 'local-file';
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [localSourceLoaded, setLocalSourceLoaded] = useState(false);
  const [localSourceUrl, setLocalSourceUrl] = useState<string | null>(null);
  const [localSourceKey, setLocalSourceKey] = useState<string | null>(null);
  const [localMessage, setLocalMessage] = useState('');

  useEffect(() => {
    const changed = sourceKey !== sharedSourceRef.current;
    sharedSourceRef.current = sourceKey;
    if (!sourceKey) {
      localMediaPermissionRef.current = null;
      setLocalSourceLoaded(false);
      setLocalSourceUrl(null);
      setLocalSourceKey(null);
      setLocalMessage('');
      return;
    }
    if (changed && localMediaPermissionRef.current !== sourceKey) localMediaPermissionRef.current = null;
    const accepted = isLocalFileSource
      ? Boolean(mediaUrl)
      : localMediaPermissionRef.current === sourceKey;
    setLocalSourceLoaded(accepted);
    setLocalSourceUrl(accepted ? mediaUrl : null);
    setLocalSourceKey(accepted ? sourceKey : null);
    if (changed) setLocalMessage('');
  }, [isLocalFileSource, mediaUrl, sourceKey]);

  const synchronizeLocalPlayer = useCallback(() => {
    const video = videoRef.current;
    const snapshot = getPlaybackSnapshot();
    const snapshotKey = snapshot ? playbackSourceKey(snapshot.source) : null;
    const snapshotMediaUrl = snapshot?.source.kind === 'url'
      ? snapshot.source.url
      : snapshotKey === sourceKey
        ? mediaUrl
        : null;
    if (
      !localSourceLoaded || !video || !snapshot || !snapshotMediaUrl ||
      localSourceKey !== snapshotKey || localSourceUrl !== snapshotMediaUrl ||
      video.readyState < HTMLMediaElement.HAVE_METADATA
    ) return;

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
  }, [getPlaybackSnapshot, getServerOffsetMs, localSourceKey, localSourceLoaded, localSourceUrl, mediaUrl, sourceKey]);

  useEffect(() => {
    const syncWhenAvailable = () => {
      if (document.visibilityState === 'visible' || document.pictureInPictureElement === videoRef.current) {
        synchronizeLocalPlayer();
      }
    };
    const timer = window.setInterval(syncWhenAvailable, 1_500);
    syncWhenAvailable();
    document.addEventListener('visibilitychange', syncWhenAvailable);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', syncWhenAvailable);
    };
  }, [
    synchronizeLocalPlayer,
    playback?.revision,
    playback?.isPlaying,
    playback?.positionMs,
    playback?.playbackRate,
    playback?.loop,
  ]);

  function allowSource(key: string) {
    localMediaPermissionRef.current = key;
  }

  function revokeSourcePermission() {
    localMediaPermissionRef.current = null;
    setLocalSourceLoaded(false);
    setLocalSourceUrl(null);
    setLocalSourceKey(null);
  }

  function loadOnThisDevice() {
    if (!sourceKey || !mediaUrl || isLocalFileSource) return;
    localMediaPermissionRef.current = sourceKey;
    setLocalSourceLoaded(true);
    setLocalSourceUrl(mediaUrl);
    setLocalSourceKey(sourceKey);
    setLocalMessage('');
  }

  function markSourceLoaded(key: string) {
    if (localMediaPermissionRef.current !== key || sourceKey !== key || !mediaUrl) return;
    setLocalSourceLoaded(true);
    setLocalSourceUrl(mediaUrl);
    setLocalSourceKey(key);
    setLocalMessage('');
  }

  function unloadOnThisDevice() {
    localMediaPermissionRef.current = null;
    setLocalSourceLoaded(false);
    setLocalSourceUrl(null);
    setLocalSourceKey(null);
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
      setLocalMessage(isLocalFileSource
        ? 'This browser could not start the selected local video. Check its format.'
        : 'This browser could not start the media. Check the URL and format.');
    }
  }

  return {
    videoRef,
    currentTime,
    duration,
    localSourceLoaded,
    localSourceUrl,
    localSourceKey,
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
    onVideoError: () => setLocalMessage(isLocalFileSource
      ? 'This browser could not play the selected local video format.'
      : 'This browser could not play the media URL or format.'),
    startLocalPlayback,
  };
}
