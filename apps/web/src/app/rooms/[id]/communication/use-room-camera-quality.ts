'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { LocalVideoTrack, Room, VideoCaptureOptions } from 'livekit-client';
import { roomCameraQualityModeForAccount, roomCameraQualityProfile, type RoomCameraQualityMode } from './room-camera-quality-policy';
import { useBrowserNetworkEstimate } from '../../../media-playback/use-browser-network-estimate';
import type { DataSaverMode } from '../../../auth-client';
import type { RoomCameraOperationRunner } from './use-room-camera-operations';
import { useAutoDismiss } from '../use-auto-dismiss';

const AUTOMATIC_PROFILE_SETTLE_MS = 4_000;

export function useRoomCameraQuality(
  track: LocalVideoTrack | null,
  turnCameraOff: () => Promise<boolean | undefined>,
  activeDeviceId: string,
  accountQualityMode: DataSaverMode,
  room: Room,
  runOperation: RoomCameraOperationRunner,
) {
  const estimate = useBrowserNetworkEstimate();
  const [mode, setMode] = useState<RoomCameraQualityMode>(() => roomCameraQualityModeForAccount(accountQualityMode));
  const [usingAccountDefault, setUsingAccountDefault] = useState(true);
  const desiredProfile = roomCameraQualityProfile(mode, estimate);
  const [profile, setProfile] = useState(desiredProfile);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState('');
  const lastAppliedCaptureRef = useRef<{ track: LocalVideoTrack; profileKey: string } | null>(null);
  const pendingCaptureProfileKeyRef = useRef<string | null>(null);
  const mountedRef = useRef(false);
  const trackRef = useRef(track);
  const profileRef = useRef(profile);
  const activeDeviceIdRef = useRef(activeDeviceId);
  const turnCameraOffRef = useRef(turnCameraOff);
  useAutoDismiss(error, () => setError(''), 8_000);
  const restartGenerationRef = useRef(0);
  trackRef.current = track;
  profileRef.current = profile;
  activeDeviceIdRef.current = activeDeviceId;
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
    setUsingAccountDefault(true);
  }, [room]);

  useEffect(() => {
    if (usingAccountDefault) setMode(roomCameraQualityModeForAccount(accountQualityMode));
  }, [accountQualityMode, usingAccountDefault]);

  useEffect(() => {
    if (!track) return;

    const lastApplied = lastAppliedCaptureRef.current;
    if (lastApplied?.track === track && lastApplied.profileKey === profile.key) return;

    if (pendingCaptureProfileKeyRef.current === profile.key) {
      pendingCaptureProfileKeyRef.current = null;
      lastAppliedCaptureRef.current = { track, profileKey: profile.key };
      return;
    }
    pendingCaptureProfileKeyRef.current = null;

    const generation = ++restartGenerationRef.current;
    setApplying(true);
    setError('');
    const operation = runOperation(async () => {
      if (generation !== restartGenerationRef.current) return;
      const currentTrack = trackRef.current;
      const currentProfile = profileRef.current;
      if (!currentTrack) return;

      try {
        const deviceId = activeDeviceIdRef.current;
        await currentTrack.restartTrack({
          resolution: { width: currentProfile.width, height: currentProfile.height },
          ...(deviceId && deviceId !== 'default' ? { deviceId: { exact: deviceId } } : {}),
        });
        if (generation === restartGenerationRef.current) {
          lastAppliedCaptureRef.current = { track: currentTrack, profileKey: currentProfile.key };
        }
      } catch {
        return 'restart-failed' as const;
      }
      return 'applied' as const;
    });
    const finish = async (result: 'applied' | 'restart-failed' | undefined) => {
      if (generation !== restartGenerationRef.current || !mountedRef.current) return;
      if (result === 'restart-failed') {
        const cameraStopped = await turnCameraOffRef.current();
        if (!mountedRef.current || generation !== restartGenerationRef.current) return;
        setError(cameraStopped
          ? 'Camera quality could not be changed, so the camera was turned off. Turn it on again to retry.'
          : 'Camera quality could not be changed and the camera state is uncertain. Turn it off, then try again.');
      }
      if (mountedRef.current && generation === restartGenerationRef.current) setApplying(false);
    };
    void operation.then(finish, () => finish('restart-failed'));
  }, [profile, runOperation, track]);

  const changeMode = useCallback((nextMode: RoomCameraQualityMode) => {
    setError('');
    setUsingAccountDefault(false);
    setMode(nextMode);
  }, []);

  const captureOptions: VideoCaptureOptions = {
    resolution: { width: profile.width, height: profile.height },
    ...(activeDeviceId && activeDeviceId !== 'default' ? { deviceId: { exact: activeDeviceId } } : {}),
  };

  const prepareCapture = useCallback((profileKey: string) => {
    pendingCaptureProfileKeyRef.current = profileKey;
  }, []);

  const cancelCapture = useCallback((profileKey: string) => {
    if (pendingCaptureProfileKeyRef.current === profileKey) pendingCaptureProfileKeyRef.current = null;
  }, []);

  return {
    mode,
    usingAccountDefault,
    changeMode,
    profile,
    captureOptions,
    prepareCapture,
    cancelCapture,
    applying,
    error,
    estimate,
  };
}
