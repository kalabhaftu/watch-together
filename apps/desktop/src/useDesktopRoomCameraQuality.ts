import { useCallback, useState } from 'react';
import {
  cameraCaptureQualityModeForAccount,
  cameraCaptureQualityProfile,
  type CameraCaptureQualityMode,
} from '../../../packages/contracts/camera-capture-quality';
import type { DataSaverMode } from '../../../packages/contracts/account-settings';
import { useDesktopNetworkEstimate } from './useDesktopNetworkEstimate';

export function useDesktopRoomCameraQuality(accountMode: DataSaverMode, active: boolean) {
  const estimate = useDesktopNetworkEstimate();
  const [overrideMode, setOverrideMode] = useState<CameraCaptureQualityMode | null>(null);
  const mode = overrideMode ?? cameraCaptureQualityModeForAccount(accountMode);
  const profile = cameraCaptureQualityProfile(mode, estimate);

  const changeMode = useCallback((nextMode: CameraCaptureQualityMode) => {
    setOverrideMode(nextMode);
  }, []);

  return {
    mode,
    profile,
    estimate,
    usingAccountDefault: overrideMode === null,
    changeMode,
    disabled: active,
  };
}
