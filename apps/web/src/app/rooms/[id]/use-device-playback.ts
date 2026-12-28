'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { playbackSourceKey, type PlaybackSnapshot } from '../../playback-contracts';
import { expectedPlaybackPositionSeconds } from './playback-sync-clock';
import { useAutoDismiss } from './use-auto-dismiss';
import { useVideoPlayIntent } from './use-video-play-intent';

const REMEMBERED_SOURCE_PREFIX = 'watch:room-media:';

function seekableTarget(video: HTMLVideoElement, target: number): number | null {
  if (!Number.isFinite(target)) return null;
  try {
    const ranges = video.seekable;
    for (let index = 0; index < ranges.length; index += 1) {
      const start = ranges.start(index);
      const end = ranges.end(index);
      if (target >= start - 0.05 && target <= end + 0.05) return Math.max(start, Math.min(end, target));
    }
  } catch {
    // The media timeline may have changed while it was being inspected.
  }
  return null;
}

function readRememberedSource(roomId: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const value = window.sessionStorage.getItem(`${REMEMBERED_SOURCE_PREFIX}${roomId}`);
    return value && value.length <= 2_100 ? value : null;
  } catch {
    return null;
  }
}

function rememberSource(roomId: string, sourceKey: string): void {
  try {
    window.sessionStorage.setItem(`${REMEMBERED_SOURCE_PREFIX}${roomId}`, sourceKey);
  } catch {
    // Storage may be unavailable in private or restricted browsing contexts.
  }
}

function forgetSource(roomId: string): void {
  try {
    window.sessionStorage.removeItem(`${REMEMBERED_SOURCE_PREFIX}${roomId}`);
  } catch {
    // Storage may be unavailable in private or restricted browsing contexts.
  }
}

export function useDevicePlayback({
  roomId,
  playback,
  mediaUrl,
  getPlaybackSnapshot,
  getServerOffsetMs,
}: {
  roomId: string;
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
  const { requestPlay, cancelPlay, hasFailure } = useVideoPlayIntent(
    videoRef, JSON.stringify([roomId, sourceKey, mediaUrl]), setLocalMessage,
  );
  useAutoDismiss(hasFailure ? null : localMessage, () => setLocalMessage(''));

  useEffect(() => {
    const previousSourceKey = sharedSourceRef.current;
    const changed = sourceKey !== previousSourceKey;
    sharedSourceRef.current = sourceKey;
    if (!sourceKey) {
      if (previousSourceKey !== null) forgetSource(roomId);
      localMediaPermissionRef.current = null;
      setLocalSourceLoaded(false);
      setLocalSourceUrl(null);
      setLocalSourceKey(null);
      setLocalMessage('');
      return;
    }
    if (changed && localMediaPermissionRef.current !== sourceKey) localMediaPermissionRef.current = null;
    const remembered = isLocalFileSource ? null : readRememberedSource(roomId);
    const accepted = isLocalFileSource
      ? Boolean(mediaUrl)
      : localMediaPermissionRef.current === sourceKey || remembered === sourceKey;
    if (accepted && !isLocalFileSource && localMediaPermissionRef.current !== sourceKey) {
      localMediaPermissionRef.current = sourceKey;
    }
    setLocalSourceLoaded(accepted);
    setLocalSourceUrl(accepted ? mediaUrl : null);
    setLocalSourceKey(accepted ? sourceKey : null);
    if (changed) setLocalMessage('');
  }, [isLocalFileSource, mediaUrl, roomId, sourceKey]);

  const synchronizeLocalPlayer = useCallback((forceSeek = false): boolean => {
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
    ) {
      if (forceSeek) setLocalMessage('Load the current video and wait for it to be ready before catching up.');
      return false;
    }

    let target = expectedPlaybackPositionSeconds(snapshot, getServerOffsetMs(), Date.now());
    if (snapshot.loop && snapshot.isPlaying && Number.isFinite(video.duration) && video.duration > 0) target %= video.duration;
    if (Number.isFinite(video.duration) && video.duration > 0) {
      // Keep playing media away from the ended boundary, but preserve a paused position at the end.
      target = Math.min(target, snapshot.isPlaying ? Math.max(0, video.duration - 0.05) : video.duration);
    }
    if (forceSeek) {
      const seekable = seekableTarget(video, target);
      if (seekable === null) {
        setLocalMessage('The room position is outside this video’s current seekable range. Try again when more media is available.');
        return false;
      }
      target = seekable;
      setLocalMessage('');
    }

    video.loop = snapshot.loop;
    if (!snapshot.isPlaying) {
      if (cancelPlay()) setLocalMessage('');
      if (!video.paused) video.pause();
    }

    const drift = target - video.currentTime;
    // A paused player cannot converge through rate correction. Seek it to the
    // authoritative position even for small changes, including while paused.
    const needsSeek = forceSeek || Math.abs(drift) > (snapshot.isPlaying ? 1.25 : 0.05);
    if (video.seeking) {
      // Let the in-flight seek complete before the next synchronization pass.
      if (forceSeek) {
        setLocalMessage('A seek is already in progress. Try catching up again when it finishes.');
        return false;
      }
    } else if (needsSeek) {
      const seekable = seekableTarget(video, target);
      if (seekable === null) {
        if (forceSeek) {
          setLocalMessage('The room position is outside this video’s current seekable range. Try again when more media is available.');
          return false;
        }
        // A stream may expose its seekable range after metadata becomes ready.
      } else {
        try { video.currentTime = seekable; } catch {
          if (forceSeek) {
            setLocalMessage('This video cannot seek to the room position right now.');
            return false;
          }
        }
      }
      video.playbackRate = snapshot.playbackRate;
    } else if (snapshot.isPlaying && Math.abs(drift) > 0.15) {
      const correction = Math.sign(drift) * Math.min(0.08, Math.abs(drift) * 0.04);
      video.playbackRate = Math.max(0.25, Math.min(2, snapshot.playbackRate + correction));
    } else {
      video.playbackRate = snapshot.playbackRate;
    }

    if (snapshot.isPlaying && video.paused) {
      void requestPlay(video);
    }
    return true;
  }, [cancelPlay, getPlaybackSnapshot, getServerOffsetMs, localSourceKey, localSourceLoaded, localSourceUrl, mediaUrl, requestPlay, sourceKey]);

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

  function loadSourceOnThisDevice(url: string) {
    const key = playbackSourceKey({ kind: 'url', url });
    localMediaPermissionRef.current = key;
    rememberSource(roomId, key);
    setLocalSourceLoaded(true);
    setLocalSourceUrl(url);
    setLocalSourceKey(key);
    setLocalMessage('');
  }

  function loadOnThisDevice() {
    if (mediaUrl && !isLocalFileSource) loadSourceOnThisDevice(mediaUrl);
  }

  function unloadOnThisDevice() {
    localMediaPermissionRef.current = null;
    forgetSource(roomId);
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
    const video = videoRef.current;
    if (video) await requestPlay(video, true);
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
    loadSourceOnThisDevice,
    loadOnThisDevice,
    unloadOnThisDevice,
    setCurrentPosition,
    onTimeUpdate: onVideoTimeUpdate,
    onLoadedMetadata,
    catchUpLocally: () => synchronizeLocalPlayer(true),
    onVideoError: () => setLocalMessage(isLocalFileSource
      ? 'This browser could not play the selected local video format.'
      : 'This browser could not play the media URL or format.'),
    startLocalPlayback,
  };
}
