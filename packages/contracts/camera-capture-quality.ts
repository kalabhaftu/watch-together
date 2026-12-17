import type { DataSaverMode } from './account-settings';
import type { NetworkQualitySnapshot } from './network-quality';

export type CameraCaptureQualityMode = 'automatic' | 'data-saver' | 'standard' | 'high';
export type CameraCaptureQualityProfileKey = '180p' | '360p' | '540p' | '720p';

export type CameraCaptureQualityProfile = {
  key: CameraCaptureQualityProfileKey;
  label: string;
  maxHeight: number;
  width: number;
  height: number;
};

const profiles = {
  '180p': { key: '180p', label: '180p', maxHeight: 180, width: 320, height: 180 },
  '360p': { key: '360p', label: '360p', maxHeight: 360, width: 640, height: 360 },
  '540p': { key: '540p', label: '540p', maxHeight: 540, width: 960, height: 540 },
  '720p': { key: '720p', label: '720p', maxHeight: 720, width: 1280, height: 720 },
} satisfies Record<CameraCaptureQualityProfileKey, CameraCaptureQualityProfile>;

const qualityModes = [
  { value: 'automatic', label: 'Automatic' },
  { value: 'data-saver', label: 'Data saver · target 180p' },
  { value: 'standard', label: 'Standard · target 540p' },
  { value: 'high', label: 'High · target 720p' },
] as const satisfies readonly { value: CameraCaptureQualityMode; label: string }[];

export function cameraCaptureQualityModeForAccount(mode: DataSaverMode): CameraCaptureQualityMode {
  if (mode === 'high') return 'high';
  if (mode === 'balanced') return 'standard';
  if (mode === 'data-saver' || mode === 'extreme') return 'data-saver';
  return 'automatic';
}

export function cameraCaptureQualityProfile(
  mode: CameraCaptureQualityMode,
  estimate: NetworkQualitySnapshot,
): CameraCaptureQualityProfile {
  if (mode === 'data-saver') return profiles['180p'];
  if (mode === 'standard') return profiles['540p'];
  if (mode === 'high') return profiles['720p'];

  if (estimate.state === 'checking') return profiles['360p'];
  if (estimate.state === 'unsupported') return profiles['540p'];
  if (!estimate.online) return profiles['180p'];

  const effectiveType = estimate.effectiveType?.toLowerCase();
  const verySlowDownlink = estimate.downlinkMbps !== null && estimate.downlinkMbps <= 0.5;
  if (effectiveType === 'slow-2g' || effectiveType === '2g' || verySlowDownlink) {
    return profiles['180p'];
  }

  const limitedDownlink = estimate.downlinkMbps !== null && estimate.downlinkMbps < 1.5;
  if (estimate.saveData || effectiveType === '3g' || limitedDownlink) {
    return profiles['360p'];
  }
  return profiles['540p'];
}

export function cameraCaptureQualityModes() {
  return qualityModes;
}
