import { useCallback, useEffect, useRef, useState } from 'react';
import type { Room } from 'livekit-client';

type CameraDevicesState = {
  devices: MediaDeviceInfo[];
  selectedDeviceId: string;
  error: string;
};

const initialState: CameraDevicesState = {
  devices: [],
  selectedDeviceId: 'default',
  error: '',
};

export function useDesktopRoomCameraDevices(room: Room | null, enabled: boolean) {
  const [state, setState] = useState(initialState);
  const mountedRef = useRef(false);
  const requestRef = useRef(0);

  const refreshDevices = useCallback(async () => {
    const request = ++requestRef.current;
    try {
      const devices = (await navigator.mediaDevices?.enumerateDevices() ?? [])
        .filter((device) => device.kind === 'videoinput' && device.deviceId && device.deviceId !== 'default');
      if (!mountedRef.current || request !== requestRef.current) return;
      setState((current) => ({ ...current, devices, error: '' }));
    } catch {
      if (!mountedRef.current || request !== requestRef.current) return;
      setState((current) => ({ ...current, devices: [], error: 'Could not load camera devices. Refresh the room and try again.' }));
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    if (!enabled || !room) {
      setState(initialState);
      return () => { mountedRef.current = false; };
    }
    const mediaDevices = navigator.mediaDevices;
    void refreshDevices();
    mediaDevices?.addEventListener('devicechange', refreshDevices);
    return () => {
      mountedRef.current = false;
      requestRef.current += 1;
      mediaDevices?.removeEventListener('devicechange', refreshDevices);
    };
  }, [enabled, refreshDevices, room]);

  const selectDevice = useCallback((deviceId: string) => {
    setState((current) => ({ ...current, selectedDeviceId: deviceId, error: '' }));
  }, []);

  return { ...state, refreshDevices, selectDevice };
}
