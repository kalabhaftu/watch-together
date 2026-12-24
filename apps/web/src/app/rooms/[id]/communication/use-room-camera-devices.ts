'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Room, RoomEvent, Track, type LocalVideoTrack } from 'livekit-client';
import type { RoomCameraOperationRunner } from './use-room-camera-operations';
import { useAutoDismiss } from '../use-auto-dismiss';

type CameraDeviceState = {
  devices: MediaDeviceInfo[];
  activeDeviceId: string;
  switching: boolean;
  error: string;
};

const initialState: CameraDeviceState = {
  devices: [],
  activeDeviceId: '',
  switching: false,
  error: '',
};

function currentTrackDeviceId(track: LocalVideoTrack | null) {
  return track?.mediaStreamTrack.getSettings().deviceId ?? '';
}

function resolveActiveDeviceId(
  room: Room,
  track: LocalVideoTrack | null,
  devices: MediaDeviceInfo[],
  previousId = '',
) {
  const trackDeviceId = currentTrackDeviceId(track);
  if (trackDeviceId) return trackDeviceId;

  const roomDeviceId = room.getActiveDevice('videoinput');
  if (roomDeviceId && roomDeviceId !== 'default' && devices.some((device) => device.deviceId === roomDeviceId)) {
    return roomDeviceId;
  }

  if (previousId && !devices.some((device) => device.deviceId === previousId)) return previousId;
  if (roomDeviceId) return roomDeviceId;
  if (devices.some((device) => device.deviceId === 'default')) return 'default';
  return '';
}

function cameraTrackEnded(room: Room, track: LocalVideoTrack | null) {
  const publicationTrack = room.localParticipant.getTrackPublication(Track.Source.Camera)?.videoTrack;
  return publicationTrack?.mediaStreamTrack.readyState === 'ended'
    || track?.mediaStreamTrack.readyState === 'ended';
}

export function useRoomCameraDevices(
  room: Room,
  track: LocalVideoTrack | null,
  cameraEnabled: boolean,
  turnCameraOff: () => Promise<boolean | undefined>,
  runOperation: RoomCameraOperationRunner,
) {
  const [state, setState] = useState<CameraDeviceState>(initialState);
  const mountedRef = useRef(false);
  const refreshSequenceRef = useRef(0);
  const trackRef = useRef(track);
  const turnCameraOffRef = useRef(turnCameraOff);
  trackRef.current = track;
  turnCameraOffRef.current = turnCameraOff;
  useAutoDismiss(state.error, () => {
    setState((current) => current.error ? { ...current, error: '' } : current);
  }, 8_000);

  const refreshDevices = useCallback(async () => {
    const sequence = ++refreshSequenceRef.current;
    try {
      const devices = await Room.getLocalDevices('videoinput', false);
      if (!mountedRef.current || sequence !== refreshSequenceRef.current) return;
      setState((current) => ({
        ...current,
        devices,
        activeDeviceId: resolveActiveDeviceId(room, trackRef.current, devices, current.activeDeviceId),
        error: '',
      }));
    } catch {
      if (!mountedRef.current || sequence !== refreshSequenceRef.current) return;
      setState((current) => ({
        ...current,
        devices: [],
        activeDeviceId: resolveActiveDeviceId(room, trackRef.current, [], current.activeDeviceId),
        error: 'Could not load camera devices. Refresh the page and try again.',
      }));
    }
  }, [room]);

  useEffect(() => {
    mountedRef.current = true;

    const onActiveDeviceChanged = (kind: MediaDeviceKind, deviceId: string) => {
      if (kind !== 'videoinput' || !mountedRef.current) return;
      setState((current) => ({ ...current, activeDeviceId: deviceId }));
    };

    room.on(RoomEvent.ActiveDeviceChanged, onActiveDeviceChanged);
    room.on(RoomEvent.MediaDevicesChanged, refreshDevices);
    navigator.mediaDevices?.addEventListener('devicechange', refreshDevices);
    void refreshDevices();

    return () => {
      mountedRef.current = false;
      refreshSequenceRef.current += 1;
      room.off(RoomEvent.ActiveDeviceChanged, onActiveDeviceChanged);
      room.off(RoomEvent.MediaDevicesChanged, refreshDevices);
      navigator.mediaDevices?.removeEventListener('devicechange', refreshDevices);
    };
  }, [refreshDevices, room]);

  const selectDevice = useCallback(async (deviceId: string) => {
    if (!deviceId || deviceId === state.activeDeviceId) return false;
    setState((current) => ({ ...current, error: '', switching: true }));

    try {
      const result = await runOperation(async () => {
        try {
          if (!cameraEnabled) {
            const currentTrack = room.localParticipant.getTrackPublication(Track.Source.Camera)?.videoTrack;
            if (currentTrack) await room.localParticipant.unpublishTrack(currentTrack);
          }
          const switched = await room.switchActiveDevice('videoinput', deviceId, true);
          if (!mountedRef.current) return { switched: false, recover: false };
          if (!switched) return { switched: false, recover: cameraTrackEnded(room, trackRef.current) };

          setState((current) => ({
            ...current,
            activeDeviceId: resolveActiveDeviceId(room, trackRef.current, current.devices, deviceId),
          }));
          return { switched: true, recover: false };
        } catch {
          return { switched: false, recover: cameraTrackEnded(room, trackRef.current) };
        }
      });

      if (!result.switched && mountedRef.current) {
        const cameraStopped = result.recover ? await turnCameraOffRef.current() : false;
        if (!mountedRef.current) return false;
        setState((current) => ({
          ...current,
          activeDeviceId: resolveActiveDeviceId(room, trackRef.current, current.devices, current.activeDeviceId),
          error: result.recover
            ? cameraStopped
              ? 'Camera switch failed and the camera was turned off. Select a camera, then turn it on again.'
              : 'Camera switch failed and the capture state is uncertain. Turn the camera off, then retry.'
            : 'Could not switch camera. Check its connection and try again.',
        }));
      }
      return result.switched;
    } finally {
      if (mountedRef.current) setState((current) => ({ ...current, switching: false }));
    }
  }, [cameraEnabled, room, runOperation, state.activeDeviceId]);

  return {
    devices: state.devices,
    activeDeviceId: state.activeDeviceId,
    switching: state.switching,
    error: state.error,
    refreshDevices,
    selectDevice,
  };
}
