import { useEffect, useRef, useState } from 'react';
import type { NetworkQualitySnapshot } from '../../../packages/contracts/network-quality';
import {
  CAMERA_AUTO_DISABLE_DELAY_MS,
  isVeryPoorCameraConnection,
} from '../../../packages/contracts/camera-auto-disable';

type UseDesktopRoomCameraAutoDisableOptions = {
  enabled: boolean;
  cameraEnabled: boolean;
  estimate: NetworkQualitySnapshot;
  suspended: boolean;
  turnCameraOff: () => Promise<boolean>;
};

export function useDesktopRoomCameraAutoDisable({
  enabled,
  cameraEnabled,
  estimate,
  suspended,
  turnCameraOff,
}: UseDesktopRoomCameraAutoDisableOptions): string {
  const [status, setStatus] = useState('');
  const mountedRef = useRef(false);
  const attemptedRef = useRef(false);
  const veryPoorConnection = isVeryPoorCameraConnection(estimate);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!enabled || !veryPoorConnection) {
      attemptedRef.current = false;
      setStatus('');
      return;
    }
    if (!cameraEnabled) {
      attemptedRef.current = false;
      return;
    }
    if (attemptedRef.current || suspended) return;

    setStatus('');
    const timer = window.setTimeout(() => {
      if (!mountedRef.current) return;

      attemptedRef.current = true;
      void turnCameraOff().then((cameraStopped) => {
        if (!mountedRef.current) return;
        setStatus(cameraStopped
          ? 'The connection stayed very poor for 15 seconds, so camera capture stopped. Turn it on again when you choose.'
          : 'The camera shutoff could not be confirmed. Check the camera control.');
      }, () => {
        if (!mountedRef.current) return;
        setStatus('The camera shutoff could not be confirmed. Check the camera control.');
      });
    }, CAMERA_AUTO_DISABLE_DELAY_MS);

    return () => window.clearTimeout(timer);
  }, [cameraEnabled, enabled, suspended, turnCameraOff, veryPoorConnection]);

  return status;
}
