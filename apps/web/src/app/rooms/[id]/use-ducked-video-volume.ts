'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { getDuckedPlaybackVolume } from '../../../../../../packages/contracts/playback-ducking';

type VolumeIntent = { volume: number; muted: boolean };

export function useDuckedVideoVolume({
  videoRef,
  sourceKey,
  enabled,
  ducking,
}: {
  videoRef: RefObject<HTMLVideoElement | null>;
  sourceKey: string | null;
  enabled: boolean;
  ducking: boolean;
}) {
  const intentRef = useRef<VolumeIntent>({ volume: 1, muted: false });
  const expectedVolumeRef = useRef(1);
  const duckingRef = useRef(ducking);
  const [level, setLevel] = useState(1);
  duckingRef.current = ducking;

  const apply = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    const intent = intentRef.current;
    const output = getDuckedPlaybackVolume(intent.volume, duckingRef.current);
    expectedVolumeRef.current = output;
    video.volume = output;
    video.muted = intent.muted;
    setLevel(intent.muted ? 0 : intent.volume);
  }, [videoRef]);

  useEffect(() => {
    if (!enabled || !sourceKey) return;
    const video = videoRef.current;
    if (!video) return;
    intentRef.current = { volume: video.volume, muted: video.muted };
    expectedVolumeRef.current = video.volume;
    const onVolumeChange = () => {
      const intent = intentRef.current;
      if (Math.abs(video.volume - expectedVolumeRef.current) > 0.0001) {
        // A change outside the custom controls is a new user volume.
        intent.volume = video.volume;
        intent.muted = video.muted;
        apply();
      } else {
        intent.muted = video.muted;
        setLevel(intent.muted ? 0 : intent.volume);
      }
    };
    video.addEventListener('volumechange', onVolumeChange);
    apply();
    return () => {
      video.removeEventListener('volumechange', onVolumeChange);
      const intent = intentRef.current;
      video.volume = intent.volume;
      video.muted = intent.muted;
    };
  }, [apply, enabled, sourceKey, videoRef]);

  useEffect(() => {
    if (enabled && sourceKey) apply();
  }, [apply, ducking, enabled, sourceKey]);

  const changeVolume = useCallback((next: number) => {
    const value = Number.isFinite(next) ? Math.max(0, Math.min(1, next)) : 0;
    if (value > 0) intentRef.current.volume = value;
    intentRef.current.muted = value === 0;
    apply();
  }, [apply]);

  const toggleMute = useCallback(() => {
    const intent = intentRef.current;
    if (intent.muted || intent.volume === 0) {
      if (intent.volume === 0) intent.volume = 1;
      intent.muted = false;
    } else {
      intent.muted = true;
    }
    apply();
  }, [apply]);

  return { level, changeVolume, toggleMute };
}
