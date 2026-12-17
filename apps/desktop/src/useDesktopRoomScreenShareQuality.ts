import { useCallback, useState } from 'react';
import {
  screenShareQualityModeForAccount,
  screenShareQualityProfile,
  type ScreenShareQualityMode,
} from '../../../packages/contracts/screen-share-quality';
import type { DataSaverMode } from '../../../packages/contracts/account-settings';
import type { NetworkQualitySnapshot } from '../../../packages/contracts/network-quality';

export function useDesktopRoomScreenShareQuality(accountMode: DataSaverMode, estimate: NetworkQualitySnapshot) {
  const [overrideMode, setOverrideMode] = useState<ScreenShareQualityMode | null>(null);
  const mode = overrideMode ?? screenShareQualityModeForAccount(accountMode);
  const profile = screenShareQualityProfile(mode, estimate);

  const changeMode = useCallback((nextMode: ScreenShareQualityMode) => {
    setOverrideMode(nextMode);
  }, []);

  return {
    mode,
    profile,
    usingAccountDefault: overrideMode === null,
    changeMode,
  };
}
