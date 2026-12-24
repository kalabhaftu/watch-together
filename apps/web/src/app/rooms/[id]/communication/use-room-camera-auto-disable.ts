'use client';

import { useEffect, useRef, useState } from 'react';
import type { NetworkQualitySnapshot } from '../../../media-playback/use-browser-network-estimate';
import {
  isVeryPoorCameraConnection,
  ROOM_CAMERA_AUTO_DISABLE_DELAY_MS,
} from './room-camera-auto-disable-policy';
import { useAutoDismiss } from '../use-auto-dismiss';

type UseRoomCameraAutoDisableOptions = {
  enabled: boolean;
  cameraEnabled: boolean;
  estimate: NetworkQualitySnapshot;
  suspended: boolean;
  turnCameraOff: () => Promise<boolean | undefined>;
};

export function useRoomCameraAutoDisable({
  enabled,
  cameraEnabled,
  estimate,
  suspended,
  turnCameraOff,
}: UseRoomCameraAutoDisableOptions): string {
  const [message, setMessage] = useState('');
  const mountedRef = useRef(false);
  const attemptedRef = useRef(false);
  useAutoDismiss(message, () => setMessage(''), 10_000);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const veryPoorConnection = isVeryPoorCameraConnection(estimate);
  useEffect(() => {
    if (!enabled) {
      attemptedRef.current = false;
      setMessage('');
      return;
    }
    if (!veryPoorConnection) {
      attemptedRef.current = false;
      setMessage('');
      return;
    }
    if (!cameraEnabled) {
      attemptedRef.current = false;
      return;
    }
    if (!attemptedRef.current) setMessage('');
    if (attemptedRef.current || suspended) return;

    const timer = window.setTimeout(() => {
      if (!mountedRef.current) return;

      attemptedRef.current = true;
      void turnCameraOff().then((cameraStopped) => {
        if (!mountedRef.current) return;
        setMessage(cameraStopped
          ? 'The connection stayed very poor for 15 seconds, so the camera is off. Turn it on again when you choose.'
          : 'The camera shutoff could not be confirmed. Check the camera control.');
      }, () => {
        if (!mountedRef.current) return;
        setMessage('The camera shutoff could not be confirmed. Check the camera control.');
      });
    }, ROOM_CAMERA_AUTO_DISABLE_DELAY_MS);

    return () => window.clearTimeout(timer);
  }, [cameraEnabled, enabled, suspended, turnCameraOff, veryPoorConnection]);

  return message;
}
