'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { LocalVideoTrack, VideoCaptureOptions } from 'livekit-client';
import { roomCameraQualityProfile, type RoomCameraQualityMode } from './room-camera-quality-policy';
import { useBrowserNetworkEstimate } from '../use-browser-network-estimate';

const AUTOMATIC_PROFILE_SETTLE_MS = 4_000;

export function useRoomCameraQuality(
  track: LocalVideoTrack | null,
  turnCameraOff: () => Promise<boolean | undefined>,
) {
  const estimate = useBrowserNetworkEstimate();
  const [mode, setMode] = useState<RoomCameraQualityMode>('automatic');
  const desiredProfile = roomCameraQualityProfile(mode, estimate);
  const [profile, setProfile] = useState(desiredProfile);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState('');
  const previousProfileKey = useRef(profile.key);
  const mountedRef = useRef(false);
  const trackRef = useRef(track);
  const profileRef = useRef(profile);
  const turnCameraOffRef = useRef(turnCameraOff);
  const restartQueueRef = useRef<Promise<void>>(Promise.resolve());
  const restartGenerationRef = useRef(0);
  trackRef.current = track;
  profileRef.current = profile;
  turnCameraOffRef.current = turnCameraOff;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (profile.key === desiredProfile.key) return;
    const delay = mode === 'automatic' ? AUTOMATIC_PROFILE_SETTLE_MS : 0;
    const timeout = window.setTimeout(() => setProfile(desiredProfile), delay);
    return () => window.clearTimeout(timeout);
  }, [desiredProfile, mode, profile.key]);

  useEffect(() => {
    const previousKey = previousProfileKey.current;
    previousProfileKey.current = profile.key;
    if (previousKey === profile.key || !track) return;

    const generation = ++restartGenerationRef.current;
    setApplying(true);
    setError('');
    const operation = restartQueueRef.current.catch(() => undefined).then(async () => {
      if (generation !== restartGenerationRef.current) return;
      const currentTrack = trackRef.current;
      const currentProfile = profileRef.current;
      if (!currentTrack) return;

      try {
        await currentTrack.restartTrack({ resolution: currentProfile.resolution });
      } catch {
        if (generation !== restartGenerationRef.current || !mountedRef.current) return;
        const cameraStopped = await turnCameraOffRef.current();
        if (!mountedRef.current) return;
        setError(cameraStopped
          ? 'Camera quality could not be changed, so the camera was turned off. Turn it on again to retry.'
          : 'Camera quality could not be changed and the camera state is uncertain. Turn it off, then try again.');
      }
    });
    restartQueueRef.current = operation.catch(() => undefined);
    const finish = () => {
      if (generation === restartGenerationRef.current && mountedRef.current) setApplying(false);
    };
    void operation.then(finish, finish);
  }, [profile, track]);

  const changeMode = useCallback((nextMode: RoomCameraQualityMode) => {
    setError('');
    setMode(nextMode);
  }, []);

  const captureOptions: VideoCaptureOptions = { resolution: profile.resolution };

  return { mode, changeMode, profile, captureOptions, applying, error, estimate };
}
