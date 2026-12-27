import { useEffect, useRef, useState, type SyntheticEvent } from 'react';
import type { PlaybackSnapshot } from './desktop-playback-contracts';
import { getDuckedPlaybackVolume } from '../../../packages/contracts/playback-ducking';
import { playbackSourceKey } from '../../../packages/contracts/room-playback';

function expectedPositionSeconds(playback: PlaybackSnapshot, serverOffsetMs: number, nowMs: number): number {
  if (!playback.isPlaying) return playback.positionMs / 1_000;
  const updatedAt = Date.parse(playback.updatedAt);
  if (!Number.isFinite(updatedAt)) return playback.positionMs / 1_000;
  const elapsed = Math.max(0, nowMs + serverOffsetMs - updatedAt) / 1_000;
  return playback.positionMs / 1_000 + elapsed * playback.playbackRate;
}

function synchronizedPosition(playback: PlaybackSnapshot, serverOffsetMs: number, nowMs: number, duration: number): number {
  let target = expectedPositionSeconds(playback, serverOffsetMs, nowMs);
  if (Number.isFinite(duration) && duration > 0) {
    target = playback.loop ? target % duration : Math.min(target, Math.max(0, duration - 0.05));
  }
  return target;
}

function isVideoVisibleForPlayback(video: HTMLVideoElement): boolean {
  return document.visibilityState === 'visible' || document.pictureInPictureElement === video;
}

export function useDesktopLocalMedia({
  playback,
  localFileUrl,
  roomMedia,
  getPlaybackSnapshot,
  getServerOffsetMs,
  ducking,
}: {
  playback: PlaybackSnapshot | null;
  localFileUrl: string | null;
  roomMedia: { isRoomMedia: boolean; url: string | null };
  getPlaybackSnapshot(): PlaybackSnapshot | null;
  getServerOffsetMs(): number;
  ducking: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [localSource, setLocalSource] = useState<string | null>(null);
  const [localMessage, setLocalMessage] = useState('');
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [metadataRevision, setMetadataRevision] = useState(0);
  const [localVolume, setLocalVolume] = useState(1);
  const playbackUrl = playback?.source.kind === 'url' ? playback.source.url : null;
  const mediaUrl = roomMedia.isRoomMedia ? roomMedia.url : playbackUrl
    ? (localSource === playbackUrl ? playbackUrl : null)
    : playback?.source.kind === 'local-file'
      ? localFileUrl
      : null;
  const mediaSourceKey = playback ? playbackSourceKey(playback.source) : null;
  const localPlayerReady = Boolean(mediaUrl);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = getDuckedPlaybackVolume(localVolume, ducking);
    return () => { video.volume = localVolume; };
  }, [localVolume, ducking, mediaUrl, metadataRevision]);

  useEffect(() => {
    const video = videoRef.current;
    if (
      !playback?.isPlaying ||
      !localPlayerReady ||
      !video ||
      video.readyState < HTMLMediaElement.HAVE_METADATA ||
      !isVideoVisibleForPlayback(video)
    ) return;
    const timer = window.setInterval(() => {
      const current = getPlaybackSnapshot();
      if (
        !isVideoVisibleForPlayback(video) ||
        video.readyState < HTMLMediaElement.HAVE_METADATA ||
        !current ||
        !current.isPlaying
      ) return;
      const target = synchronizedPosition(current, getServerOffsetMs(), Date.now(), video.duration);
      if (Math.abs(video.currentTime - target) > 1.8) video.currentTime = target;
    }, 2_000);
    return () => window.clearInterval(timer);
  }, [getPlaybackSnapshot, getServerOffsetMs, playback?.isPlaying, localPlayerReady, mediaUrl, metadataRevision]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !playback || !localPlayerReady || video.readyState < HTMLMediaElement.HAVE_METADATA) return;
    video.playbackRate = playback.playbackRate;
    video.loop = playback.loop;
    const target = synchronizedPosition(playback, getServerOffsetMs(), Date.now(), video.duration);
    if (Math.abs(video.currentTime - target) > 1.8) video.currentTime = target;
    if (!playback.isPlaying) video.pause();
  }, [getServerOffsetMs, playback, localPlayerReady, mediaUrl, metadataRevision]);

  function loadOnThisDevice(sourceUrl: string) {
    setLocalMessage('');
    setLocalSource(sourceUrl);
    setCurrentTime(0);
    setDuration(0);
  }

  function handleLocalPlay() {
    const video = videoRef.current;
    if (!video) return;
    setLocalMessage('');
    void video.play().catch(() => setLocalMessage('Playback was blocked on this device. Press play again or check the source and device support.'));
  }

  function playForSharedCommand() {
    const video = videoRef.current;
    if (!video) return;
    setLocalMessage('');
    void video.play().catch(() => setLocalMessage('Shared playback started. Press “Play here” to start this device.'));
  }

  function onTimeUpdate(event: SyntheticEvent<HTMLVideoElement>) {
    setCurrentTime(event.currentTarget.currentTime);
  }

  function onLoadedMetadata(event: SyntheticEvent<HTMLVideoElement>) {
    setDuration(Number.isFinite(event.currentTarget.duration) ? event.currentTarget.duration : 0);
    setCurrentTime(event.currentTarget.currentTime);
    event.currentTarget.volume = getDuckedPlaybackVolume(localVolume, ducking);
    setMetadataRevision((revision) => revision + 1);
  }

  function setVolume(value: number) {
    setLocalVolume(value);
    if (videoRef.current) videoRef.current.volume = getDuckedPlaybackVolume(value, ducking);
  }

  function seekLocalVideo(value: number) {
    if (videoRef.current && localPlayerReady) videoRef.current.currentTime = value;
  }

  function pauseLocalVideo() {
    videoRef.current?.pause();
  }

  return {
    videoRef,
    mediaUrl,
    mediaSourceKey,
    localPlayerReady,
    localMessage,
    currentTime,
    duration,
    localVolume,
    loadOnThisDevice,
    handleLocalPlay,
    playForSharedCommand,
    onTimeUpdate,
    onLoadedMetadata,
    onVideoError: () => setLocalMessage('This media could not be played on this device. Check the file or URL, codec support, and platform restrictions.'),
    setVolume,
    seekLocalVideo,
    pauseLocalVideo,
  };
}
